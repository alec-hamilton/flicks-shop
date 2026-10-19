import { useForm } from "@tanstack/react-form";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { Card, CardContent, CardHeader } from "#/components/card";
import { PageHeading } from "#/components/pageHeading";
import { Table } from "#/components/table";
import { Tag } from "#/components/tag";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { useStaffFn } from "#/components/useStaffFn";
import { formatAddressOnOneLine, formatDay, memberName } from "#/lib/format";
import { changeCopyState } from "#/server/staff/copies";
import { findCopyOut, today } from "#/server/staff/counter";
import type { CopyOutFound } from "#/server/staff/counter.server";
import type {
	MemberMatch,
	MemberSearch,
} from "#/server/staff/memberDirectory.server";
import { findMember } from "#/server/staff/members";

/**
 * The home screen: find a Member by Member number, or by words of their name, address, email or
 * phone number. One match opens that Member; several are listed under the cards to pick from. Or
 * type a Copy label to return it: its Member's page opens with it ticked to return.
 */
export const Route = createFileRoute("/admin/_staff/")({
	loader: async () => ({ today: await today() }),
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
			<div className="grid grid-cols-[repeat(auto-fit,minmax(min(340px,100%),1fr))] items-start gap-6">
				<FindMember results={results} onResults={setResults} />
				<ReturnCopy />
			</div>
			{results?.search.found === "several" ? (
				<Matches query={results.query} members={results.search.members} />
			) : null}
		</div>
	);
}

/** The classes of the big box each card types into, and of the button beside it. */
const bigInput = "h-14 text-xl md:text-xl";
const bigButton = "h-14 px-6";

/** A message about what was typed in a card, under its box. */
function Message({ children }: { children: ReactNode }) {
	return (
		<output className="block rounded-md border bg-muted/50 p-3 text-sm">
			{children}
		</output>
	);
}

/** An outline button that opens the page for adding a Member. */
function AddMemberButton() {
	return (
		<Button asChild variant="outline" size="sm">
			<Link to="/admin/members/new">Add a Member</Link>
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
	const find = useStaffFn(findMember);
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
					to: "/admin/members/$memberNumber",
					params: { memberNumber: String(search.memberNumber) },
				});
			} else {
				onResults({ query: value.query.trim(), search });
			}
		},
	});

	return (
		<Card>
			<CardHeader
				heading={
					<h2 className="text-lg leading-8 font-semibold">Find a Member</h2>
				}
				actions={<AddMemberButton />}
			/>
			<CardContent>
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
							<div className="space-y-2">
								<Label htmlFor={field.name}>
									Member number, name, address, phone or email
								</Label>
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
								{field.state.meta.errors.map((error) => (
									<p key={error} className="text-sm text-destructive">
										{error}
									</p>
								))}
								<p
									id={`${field.name}-hint`}
									className="text-sm text-muted-foreground"
								>
									One match opens the Member straight away.
								</p>
							</div>
						)}
					</form.Field>
				</form>
				{results ? <SearchMessage {...results} /> : null}
			</CardContent>
		</Card>
	);
}

/** What a search says under its box when it found no Members to list: none, or too many. */
function SearchMessage({ query, search }: Results) {
	switch (search.found) {
		case "none":
			return (
				<Message>
					<span className="flex flex-wrap items-center justify-between gap-3">
						<span>No Member matches “{query}”.</span>
						<AddMemberButton />
					</span>
				</Message>
			);
		case "tooMany":
			return (
				<Message>
					Too many Members match “{query}” to list. Add more of their name,
					address, email or phone number to narrow the search.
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
	const find = useStaffFn(findCopyOut);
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
					to: "/admin/members/$memberNumber",
					params: { memberNumber: String(found.memberNumber) },
					search: { return: found.copyLabel },
				});
			} else {
				setNotOut(found);
			}
		},
	});

	return (
		<Card>
			<CardHeader
				heading={
					<h2 className="text-lg leading-8 font-semibold">Return a Copy</h2>
				}
			/>
			<CardContent>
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
							<div className="space-y-2">
								<Label htmlFor={field.name}>Copy label, typed or scanned</Label>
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
										className={`${bigInput} font-mono`}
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
								{field.state.meta.errors.map((error) => (
									<p key={error} className="text-sm text-destructive">
										{error}
									</p>
								))}
								<p
									id={`${field.name}-hint`}
									className="text-sm text-muted-foreground"
								>
									Opens the Member who has it, with the return ready to confirm.
								</p>
							</div>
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
								<>
									<CopyLabel>{notOut.copyLabel}</CopyLabel> isn't Out, so
									there's nothing to return.
								</>
							) : (
								<>
									No Copy has label <CopyLabel>{notOut.copyLabel}</CopyLabel>.
								</>
							)}
						</Message>
					)
				) : null}
			</CardContent>
		</Card>
	);
}

function CopyLabel({ children }: { children: string }) {
	return <span className="font-mono font-semibold">{children}</span>;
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
	const change = useStaffFn(changeCopyState);
	const [outcome, setOutcome] = useState<"inStock" | "noSuchCopy" | null>(null);
	const [saving, setSaving] = useState(false);
	const label = <CopyLabel>{copy.copyLabel}</CopyLabel>;

	if (outcome === "inStock") {
		return (
			<Message>
				{label} is back in stock, so it can be rented.{" "}
				<Link
					to="/admin/copies/$copyLabel"
					params={{ copyLabel: copy.copyLabel }}
					className="underline underline-offset-4"
				>
					Open it
				</Link>
			</Message>
		);
	}
	return (
		<Message>
			<span className="flex flex-col items-start gap-3">
				<span>
					{label} isn't Out: it's{" "}
					{/* Missing or stolen, which copyStateTone has as wrong. */}
					<Tag tone="bad">{copy.copyState}</Tag>. If it's turned up, put it back
					in stock to rent it again.
				</span>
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
					<span className="text-destructive">
						No Copy has this label any more.
					</span>
				) : null}
			</span>
		</Message>
	);
}

/** The Members a search found, for Staff to pick the one they're serving. */
function Matches({
	query,
	members,
}: {
	query: string;
	members: MemberMatch[];
}) {
	return (
		<section aria-labelledby="matches" className="space-y-3">
			<h2 id="matches" className="text-xl font-semibold">
				{members.length} Members match “{query}”
			</h2>
			<Table>
				<thead>
					<tr>
						<th>Member no.</th>
						<th>Name</th>
						<th>Address</th>
						<th>Phone</th>
					</tr>
				</thead>
				<tbody>
					{members.map((member) => {
						const link = {
							to: "/admin/members/$memberNumber",
							params: { memberNumber: String(member.memberNumber) },
							className: "font-medium underline underline-offset-4",
						} as const;
						const name = memberName(member);
						return (
							<tr key={member.memberNumber} className="align-top">
								<td className="font-mono">
									<Link {...link}>{member.memberNumber}</Link>
								</td>
								<td>{name ? <Link {...link}>{name}</Link> : <None />}</td>
								<td>
									{member.address ? (
										formatAddressOnOneLine(member.address)
									) : (
										<None />
									)}
								</td>
								<td className="whitespace-nowrap">
									{member.phones.length > 0 ? (
										member.phones.map((phone) => <div key={phone}>{phone}</div>)
									) : (
										<None />
									)}
								</td>
							</tr>
						);
					})}
				</tbody>
			</Table>
		</section>
	);
}

/** What a list shows for a detail a Member doesn't have. */
function None() {
	return <span className="text-muted-foreground">none</span>;
}
