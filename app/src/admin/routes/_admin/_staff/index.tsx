import { useForm } from "@tanstack/react-form";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import {
	SearchByRadios,
	searchWordsProblem,
	useCatalogueSearchForm,
} from "#/admin/components/catalogueSearchForm";
import { PageHeading } from "#/admin/components/pageHeading";
import { StaffNotes } from "#/admin/components/staffNotes";
import { Alert, AlertDescription } from "#/admin/components/ui/alert";
import { Badge } from "#/admin/components/ui/badge";
import { Button } from "#/admin/components/ui/button";
import {
	Card,
	CardAction,
	CardContent,
	CardHeader,
	CardTitle,
} from "#/admin/components/ui/card";
import {
	Field,
	FieldDescription,
	FieldError,
	FieldLabel,
} from "#/admin/components/ui/field";
import { Icon } from "#/admin/components/ui/icon";
import { Input } from "#/admin/components/ui/input";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/admin/components/ui/table";
import { useStaffFn } from "#/admin/components/useStaffFn";
import usersIcon from "#/admin/icons/users.png";
import {
	defaultCatalogueSearch,
	noFilters,
	type SearchMode,
} from "#/admin/lib/catalogueSearch";
import {
	formatAddressOnOneLine,
	formatDay,
	formatMemberCount,
	formatShortDay,
	memberName,
} from "#/admin/lib/format";
import { cn } from "#/admin/lib/utils";
import { changeCopyState } from "#/admin/server/staff/copies";
import { findCopyOut, today } from "#/admin/server/staff/counter";
import type { CopyOutFound } from "#/admin/server/staff/counter.server";
import type {
	MemberMatch,
	MemberSearch,
} from "#/admin/server/staff/memberDirectory.server";
import { findMember } from "#/admin/server/staff/members";
import { staffNotes } from "#/admin/server/staff/staffNotes";

/**
 * The home screen: find a Member by Member number, or by words of their name, address, email or
 * phone number. One match opens that Member; several are listed under the cards to pick from, or
 * just those surnamed a word typed when too many match. Or type a Copy label to return it: its
 * Member's page opens with it ticked to return. Or search the catalogue by Title or by Person, for
 * a customer asking after a film: the Titles page opens with what it found. Beside them, the
 * notes Staff leave each other.
 */
export const Route = createFileRoute("/_admin/_staff/")({
	loader: async () => {
		const [day, notes] = await Promise.all([today(), staffNotes()]);
		return { today: day, staffNotes: notes };
	},
	component: Home,
});

/** What a search that didn't open a Member found, and what was typed for it. */
type Results = {
	query: string;
	search: Exclude<MemberSearch, { found: "one" }>;
};

function Home() {
	const loaded = Route.useLoaderData();
	const [results, setResults] = useState<Results | null>(null);

	return (
		<div className="space-y-6">
			<PageHeading aside={formatDay(loaded.today)}>Counter</PageHeading>
			{/* Two columns filled down each in turn: Find a Member over Return a Copy, and Find a
			    Title over Staff notes, each beside the other and as tall as it. On a narrow screen,
			    all four in a column, in the order Tab takes them. */}
			<div className="grid gap-6 md:grid-flow-col md:grid-cols-2 md:grid-rows-[auto_auto]">
				<FindMember results={results} onResults={setResults} />
				<ReturnCopy />
				<FindTitle />
				<StaffNotes notes={loaded.staffNotes} today={loaded.today} />
			</div>
			{results?.search.found === "several" ? (
				<Matches
					heading={`${formatMemberCount(results.search.members.length)} match “${results.query}”`}
					members={results.search.members}
				/>
			) : results?.search.found === "surnamed" ? (
				<Matches
					heading={`${formatMemberCount(results.search.members.length)} surnamed ${results.search.surnames.join(" or ")}`}
					members={results.search.members}
				/>
			) : null}
		</div>
	);
}

/** The classes of the big box each card types into, and of the button beside it. */
const bigInput = "h-14 text-xl md:text-xl";
const bigButton = "h-14 px-6";

/**
 * A message about what was typed in a card, under its box. Each child is a row of it, so a
 * sentence goes in a p of its own.
 */
function Message({
	className,
	children,
}: {
	/** The classes of the message's text, such as to lay its rows out beside each other. */
	className?: string;
	children: ReactNode;
}) {
	return (
		<Alert role="status">
			<AlertDescription className={cn("text-foreground", className)}>
				{children}
			</AlertDescription>
		</Alert>
	);
}

/** An outline button that opens the page for adding a Member. */
function AddMemberButton() {
	return (
		<Button asChild variant="outline" size="sm">
			<Link to="/members/new">
				<Icon src={usersIcon} />
				Add a Member
			</Link>
		</Button>
	);
}

/**
 * Finds the Member typed: opens them if only one matches, or says why it can't, leaving several
 * matches for the page to list.
 */
function FindMember({
	results,
	onResults,
}: {
	results: Results | null;
	onResults: (results: Results | null) => void;
}) {
	const navigate = useNavigate();
	const find = useStaffFn(findMember, "Couldn't find the Member");
	const form = useForm({
		defaultValues: { query: "" },
		onSubmit: async ({ value }) => {
			onResults(null);
			const search = await find({ data: { query: value.query } });
			if (search === undefined) {
				return;
			}
			if (search.found === "one") {
				await navigate({
					to: "/members/$memberNumber",
					params: { memberNumber: String(search.memberNumber) },
				});
			} else {
				onResults({ query: value.query.trim(), search });
			}
		},
	});

	return (
		<Card className="h-full">
			<CardHeader className="border-b">
				<CardTitle className="text-lg leading-8">
					<h2>Find a Member</h2>
				</CardTitle>
				<CardAction>
					<AddMemberButton />
				</CardAction>
			</CardHeader>
			<CardContent className="space-y-4">
				<form
					onSubmit={(event) => {
						event.preventDefault();
						void form.handleSubmit();
					}}
				>
					<form.Field
						name="query"
						validators={{
							onSubmit: ({ value }) =>
								value.trim() === ""
									? "Type a Member number or words to find a Member by."
									: undefined,
						}}
					>
						{(field) => (
							<Field className="gap-2">
								<FieldLabel htmlFor={field.name}>
									Member number, name, address, phone or email
								</FieldLabel>
								<div className="flex gap-2">
									<Input
										id={field.name}
										name={field.name}
										autoComplete="off"
										autoFocus
										placeholder="e.g. 4182 or robin ash"
										aria-describedby={`${field.name}-hint`}
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={(event) => field.handleChange(event.target.value)}
										aria-invalid={field.state.meta.errors.length > 0}
										className={bigInput}
									/>
									<form.Subscribe selector={(state) => state.isSubmitting}>
										{(isSubmitting) => (
											<Button
												type="submit"
												disabled={isSubmitting}
												className={bigButton}
											>
												Find
											</Button>
										)}
									</form.Subscribe>
								</div>
								<FieldError
									errors={field.state.meta.errors.map((message) => ({
										message,
									}))}
								/>
								<FieldDescription id={`${field.name}-hint`}>
									One match opens the Member straight away.
								</FieldDescription>
							</Field>
						)}
					</form.Field>
				</form>
				{results ? <SearchMessage {...results} /> : null}
			</CardContent>
		</Card>
	);
}

/**
 * What a search says under its box when it didn't list every Member it found: none, too many, or
 * too many but for those surnamed a word typed.
 */
function SearchMessage({ query, search }: Results) {
	switch (search.found) {
		case "none":
			return (
				<Message className="flex flex-wrap items-center justify-between gap-3">
					<p>No Member matches “{query}”.</p>
					<AddMemberButton />
				</Message>
			);
		case "tooMany":
			return (
				<Message>
					<p>
						Too many Members match “{query}” to list. Add more of their name,
						address, email or phone number to narrow the search.
					</p>
				</Message>
			);
		case "surnamed":
			return (
				<Message>
					<p>
						{formatMemberCount(search.matched)} match “{query}”, too many to
						list, so only those surnamed {search.surnames.join(" or ")} are. Add
						more of their name, address, email or phone number to narrow the
						search.
					</p>
				</Message>
			);
		case "several":
			return null;
	}
}

/**
 * A Copy label typed to return its Copy: opens the page of the Member it's Out to with it ticked
 * to return, so any Overdue fee is dealt with while they're there, or says why it can't.
 */
function ReturnCopy() {
	const navigate = useNavigate();
	const find = useStaffFn(findCopyOut, "Couldn't look up the Copy");
	const [notOut, setNotOut] = useState<Exclude<
		CopyOutFound,
		{ found: "out" }
	> | null>(null);
	const form = useForm({
		defaultValues: { label: "" },
		onSubmit: async ({ value }) => {
			setNotOut(null);
			const found = await find({ data: { label: value.label } });
			if (found === undefined) {
				return;
			}
			if (found.found === "out") {
				await navigate({
					to: "/members/$memberNumber",
					params: { memberNumber: String(found.memberNumber) },
					search: { return: found.copyLabel },
				});
			} else {
				setNotOut(found);
			}
		},
	});

	return (
		<Card className="h-full">
			{/* As tall as Find a Member's header, with its Add a Member button, as every card's on the
			    counter is. */}
			<CardHeader className="min-h-8 border-b">
				<CardTitle className="text-lg leading-8">
					<h2>Return a Copy</h2>
				</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">
				<form
					onSubmit={(event) => {
						event.preventDefault();
						void form.handleSubmit();
					}}
				>
					<form.Field
						name="label"
						validators={{
							onSubmit: ({ value }) =>
								value.trim() === ""
									? "Type the Copy label of a Copy that's come back."
									: undefined,
						}}
					>
						{(field) => (
							<Field className="gap-2">
								<FieldLabel htmlFor={field.name}>Copy label</FieldLabel>
								<div className="flex gap-2">
									<Input
										id={field.name}
										name={field.name}
										autoComplete="off"
										placeholder="e.g. 24310-XC"
										aria-describedby={`${field.name}-hint`}
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={(event) => field.handleChange(event.target.value)}
										aria-invalid={field.state.meta.errors.length > 0}
										className={bigInput}
									/>
									<form.Subscribe selector={(state) => state.isSubmitting}>
										{(isSubmitting) => (
											<Button
												type="submit"
												disabled={isSubmitting}
												className={bigButton}
											>
												Return
											</Button>
										)}
									</form.Subscribe>
								</div>
								<FieldError
									errors={field.state.meta.errors.map((message) => ({
										message,
									}))}
								/>
								<FieldDescription id={`${field.name}-hint`}>
									Opens the Member who has it, with the return ready to confirm.
								</FieldDescription>
							</Field>
						)}
					</form.Field>
				</form>
				{notOut ? (
					notOut.found === "missingOrStolen" ? (
						// Keyed by the label, so each such Copy found starts afresh.
						<BackInStock key={notOut.copyLabel} copy={notOut} />
					) : (
						<Message>
							{notOut.found === "notOut" ? (
								<p>
									<CopyLabel>{notOut.copyLabel}</CopyLabel> isn't Out, so
									there's nothing to return.
								</p>
							) : (
								<p>
									No Copy has label <CopyLabel>{notOut.copyLabel}</CopyLabel>.
								</p>
							)}
						</Message>
					)
				) : null}
			</CardContent>
		</Card>
	);
}

/** The card's label for its box, and an example for the box, for each way of searching. */
const findTitleWording: Record<SearchMode, { label: string; example: string }> =
	{
		title: {
			label: "Title number or name",
			example: "e.g. 20345 or brief encounter",
		},
		person: { label: "Person's name", example: "e.g. celia johnson" },
	};

/**
 * Searches the catalogue by Title or by Person, as the catalogue's pages do: the Titles page opens
 * with what it found, or the Title, or the Person's Titles, if only one matches.
 */
function FindTitle() {
	const form = useCatalogueSearchForm(defaultCatalogueSearch);

	return (
		<Card className="h-full">
			{/* As tall as Find a Member's header, with its Add a Member button, so the two boxes'
			    inputs line up. */}
			<CardHeader className="min-h-8 border-b">
				<CardTitle className="text-lg leading-8">
					<h2>Find a Title</h2>
				</CardTitle>
			</CardHeader>
			<CardContent>
				<form
					onSubmit={(event) => {
						event.preventDefault();
						void form.handleSubmit();
					}}
				>
					<form.Field
						name="words"
						validators={{
							onSubmit: ({ value, fieldApi }) =>
								searchWordsProblem(
									fieldApi.form.getFieldValue("by"),
									value,
									noFilters,
								),
						}}
					>
						{(field) => (
							<form.Subscribe selector={(state) => state.values.by}>
								{(by) => (
									<Field className="gap-2">
										<FieldLabel htmlFor={field.name}>
											{findTitleWording[by].label}
										</FieldLabel>
										<div className="flex gap-2">
											<Input
												id={field.name}
												name={field.name}
												autoComplete="off"
												placeholder={findTitleWording[by].example}
												value={field.state.value}
												onBlur={field.handleBlur}
												onChange={(event) =>
													field.handleChange(event.target.value)
												}
												aria-invalid={field.state.meta.errors.length > 0}
												className={bigInput}
											/>
											<form.Subscribe selector={(state) => state.isSubmitting}>
												{(isSubmitting) => (
													<Button
														type="submit"
														disabled={isSubmitting}
														className={bigButton}
													>
														Find
													</Button>
												)}
											</form.Subscribe>
										</div>
										<form.Field name="by">
											{(byField) => (
												<SearchByRadios
													value={byField.state.value}
													onChange={byField.handleChange}
												/>
											)}
										</form.Field>
										<FieldError
											errors={field.state.meta.errors.map((message) => ({
												message,
											}))}
										/>
									</Field>
								)}
							</form.Subscribe>
						)}
					</form.Field>
				</form>
			</CardContent>
		</Card>
	);
}

function CopyLabel({ children }: { children: string }) {
	return <span className="font-semibold">{children}</span>;
}

/**
 * A Copy typed in to return that isn't Out, as it's missing or stolen, offered back into stock
 * with the Copy state change, so a disc that's turned up can be rented again.
 */
function BackInStock({
	copy,
}: {
	copy: Extract<CopyOutFound, { found: "missingOrStolen" }>;
}) {
	const change = useStaffFn(
		changeCopyState,
		"Couldn't put the Copy back in stock",
	);
	const [outcome, setOutcome] = useState<"inStock" | "noSuchCopy" | null>(null);
	const [saving, setSaving] = useState(false);
	const label = <CopyLabel>{copy.copyLabel}</CopyLabel>;

	if (outcome === "inStock") {
		return (
			<Message>
				<p>
					{label} is back in stock, so it can be rented.{" "}
					<Link
						to="/copies/$copyLabel"
						params={{ copyLabel: copy.copyLabel }}
						className="underline underline-offset-4"
					>
						Open it
					</Link>
				</p>
			</Message>
		);
	}
	return (
		<Message className="gap-3">
			<p>
				{label} isn't Out: it's{" "}
				{/* Missing or stolen, which copyStateVariant has as wrong. */}
				<Badge variant="destructive">{copy.copyState}</Badge>. If it's turned
				up, put it back in stock to rent it again.
			</p>
			<Button
				type="button"
				variant="outline"
				size="sm"
				disabled={saving}
				onClick={async () => {
					setSaving(true);
					try {
						const changed = await change({
							data: { copyLabel: copy.copyLabel, copyState: "in_stock" },
						});
						if (changed) {
							setOutcome(changed.changed ? "inStock" : "noSuchCopy");
						}
					} finally {
						setSaving(false);
					}
				}}
			>
				Put back in stock
			</Button>
			{outcome === "noSuchCopy" ? (
				<p className="text-destructive">No Copy has this label any more.</p>
			) : null}
		</Message>
	);
}

/** The Members a search found, for Staff to pick the one they're serving. */
function Matches({
	heading,
	members,
}: {
	/** What they are, such as "87 Members match “parsons”". */
	heading: string;
	members: MemberMatch[];
}) {
	return (
		<section aria-labelledby="matches" className="space-y-3">
			<h2 id="matches" className="text-xl font-semibold">
				{heading}
			</h2>
			{/* Up to 1,000 rows, so their column headers stick to the top of the window as it scrolls
			    them, over the 1rem it pads its content by. */}
			<Table containerClassName="overflow-visible">
				<TableHeader className="sticky -top-4 z-10">
					<TableRow>
						<TableHead>Member no.</TableHead>
						<TableHead>Name</TableHead>
						<TableHead>Address</TableHead>
						<TableHead>Phone</TableHead>
						<TableHead>Joined</TableHead>
						<TableHead>Last Rental</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{members.map((member) => {
						const link = {
							to: "/members/$memberNumber",
							params: { memberNumber: String(member.memberNumber) },
							className: "font-medium underline underline-offset-4",
						} as const;
						const name = memberName(member);
						return (
							<TableRow key={member.memberNumber} className="[&>td]:align-top">
								<TableCell>
									<Link {...link}>{member.memberNumber}</Link>
								</TableCell>
								<TableCell className="whitespace-normal">
									{name ? <Link {...link}>{name}</Link> : <None />}
								</TableCell>
								<TableCell className="whitespace-normal">
									{member.address ? (
										formatAddressOnOneLine(member.address)
									) : (
										<None />
									)}
								</TableCell>
								<TableCell>
									{member.phones.length > 0 ? (
										member.phones.map((phone) => <div key={phone}>{phone}</div>)
									) : (
										<None />
									)}
								</TableCell>
								<TableCell>
									{member.joinDate ? formatShortDay(member.joinDate) : <None />}
								</TableCell>
								<TableCell>
									{member.lastRentedDate ? (
										formatShortDay(member.lastRentedDate)
									) : (
										<None>never</None>
									)}
								</TableCell>
							</TableRow>
						);
					})}
				</TableBody>
			</Table>
		</section>
	);
}

/** What a list shows for a detail a Member doesn't have: none, unless given other words. */
function None({ children = "none" }: { children?: string }) {
	return <span className="text-muted-foreground">{children}</span>;
}
