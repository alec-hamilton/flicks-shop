import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { DiscardVisit } from "#/admin/components/discardVisit";
import { MoveVisitHere } from "#/admin/components/moveVisit";
import { useOpenVisit } from "#/admin/components/openVisit";
import { Alert, AlertDescription } from "#/admin/components/ui/alert";
import { Badge } from "#/admin/components/ui/badge";
import { Button } from "#/admin/components/ui/button";
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "#/admin/components/ui/card";
import { Icon } from "#/admin/components/ui/icon";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/admin/components/ui/table";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "#/admin/components/ui/tabs";
import { Visit } from "#/admin/components/visit";
import calculatorIcon from "#/admin/icons/calculator.png";
import historyIcon from "#/admin/icons/history.png";
import worldIcon from "#/admin/icons/world.png";
import {
	formatAddressOnOneLine,
	formatBalance,
	formatDay,
	formatPence,
	formatPenceChange,
	formatShortDay,
	memberNameAndNumber,
	memberNameOrNumber,
	phonesOf,
} from "#/admin/lib/format";
import { parseMemberNumber } from "#/admin/lib/memberNumber";
import { cn } from "#/admin/lib/utils";
import {
	isOpenWithNoMember,
	type Visit as OpenVisit,
	type VisitMember,
	visitOnMembersPage,
} from "#/admin/lib/visit";
import type {
	CopyOut,
	MemberPage as MemberPageData,
	Rental,
} from "#/admin/server/staff/memberDirectory.server";
import { memberPage } from "#/admin/server/staff/members";
import type { BalanceEntry } from "#/admin/server/staff/money.server";

/**
 * A Member's page: who they are and their Balance, then tabs for their visit to the counter, with
 * the Copies they have Out and their notes beside it, their whole rental history, and their Balance
 * entries. It takes over a visit with no Member yet as it opens. With `?return=<Copy label>`, as
 * the home screen opens it, that Copy Out is ticked back in on the visit the page has.
 */
export const Route = createFileRoute("/_admin/_staff/members/$memberNumber")({
	validateSearch: z.object({ return: z.string().optional() }),
	loader: async ({ params }) => {
		const memberNumber = parseMemberNumber(params.memberNumber);
		if (memberNumber === null) {
			throw notFound();
		}
		const page = await memberPage({ data: { memberNumber } });
		if (!page) {
			throw notFound();
		}
		return page;
	},
	component: MemberPage,
	notFoundComponent: NoSuchMember,
});

function NoSuchMember() {
	const { memberNumber } = Route.useParams();
	return <p>No Member has number {memberNumber}.</p>;
}

/** The Member page's tabs. */
type MemberTab = "visit" | "rentalHistory" | "balanceEntries";

function MemberPage() {
	const member = Route.useLoaderData();
	const { return: returning } = Route.useSearch();
	const navigate = Route.useNavigate();
	const [tab, setTab] = useState<MemberTab>("visit");
	const { open, dispatch, discard, moveTo } = useOpenVisit();
	const visit = visitOnMembersPage(open, member, member.today);
	const returningCopy = member.copiesOut.find(
		(copy) => copy.copyLabel === returning,
	);
	// A visit with no Member yet, which the page shows as theirs already, becomes theirs in the
	// window too, so it stays theirs wherever Staff go next.
	const takingOver = isOpenWithNoMember(open);
	useEffect(() => {
		if (takingOver) {
			dispatch({
				member,
				today: member.today,
				event: { type: "takenOver", member },
			});
		}
	}, [takingOver, member, dispatch]);
	const visitDay = visit?.today;
	// The Copy to return is ticked back in once the page has a visit, a new one, theirs already
	// open, one with no Member yet it takes over or someone else's moved here, so not while
	// someone else's is, and leaves the address, so it's ticked in only once.
	useEffect(() => {
		if (returningCopy && visitDay !== undefined) {
			dispatch({
				member,
				today: visitDay,
				event: {
					type: "returnTicked",
					copy: returningCopy,
					returnedDate: visitDay,
				},
			});
			void navigate({ search: {}, replace: true });
		}
	}, [returningCopy, visitDay, member, dispatch, navigate]);

	return (
		<article className="space-y-5">
			<MemberHeader
				member={member}
				onBalanceEntries={() => setTab("balanceEntries")}
			/>

			<Tabs value={tab} onValueChange={(value) => setTab(value as MemberTab)}>
				<TabsList>
					<TabsTrigger value="visit">
						<Icon src={worldIcon} />
						Visit
					</TabsTrigger>
					<TabsTrigger value="rentalHistory">
						<Icon src={historyIcon} />
						Rental history ({member.rentalHistory.length})
					</TabsTrigger>
					<TabsTrigger value="balanceEntries">
						<Icon src={calculatorIcon} />
						Balance entries
					</TabsTrigger>
				</TabsList>

				{/* Always mounted, only hidden, so a visit in progress survives a look at the records. */}
				<TabsContent
					value="visit"
					forceMount
					className="space-y-5 data-[state=inactive]:hidden"
				>
					{member.copiesOut.some((copy) => copy.overdue) ? (
						<div className="space-y-2">
							{member.copiesOut.map((copy) => (
								<OverdueBanner key={copy.copyLabel} copy={copy} />
							))}
						</div>
					) : null}

					{visit ? (
						// Keyed by the Member, so what one Member's visit shows never carries over to another's.
						<Visit
							key={member.memberNumber}
							visit={visit}
							copiesOut={member.copiesOut}
							balance={member.balance}
							notes={member.notes}
						/>
					) : open?.member ? (
						<SomeoneElsesVisit
							visit={open}
							member={open.member}
							here={member}
							onMove={() => moveTo(member)}
							onDiscard={discard}
						/>
					) : null}
				</TabsContent>

				<TabsContent value="rentalHistory">
					<RentalHistory
						rentals={member.rentalHistory}
						copiesOut={member.copiesOut}
					/>
				</TabsContent>

				<TabsContent value="balanceEntries">
					<BalanceEntries entries={member.balanceEntries} />
				</TabsContent>
			</Tabs>
		</article>
	);
}

/**
 * Who the Member is: their Member number and the day they joined, their name, how to reach them on
 * one line, and their Balance beside it.
 */
function MemberHeader({
	member,
	onBalanceEntries,
}: {
	member: MemberPageData;
	/** Opens the Balance entries tab. */
	onBalanceEntries: () => void;
}) {
	const phones = phonesOf(member);

	return (
		// The visit's columns, so the Balance is as wide as what's beside the visit.
		<header className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
			<div className="min-w-0 space-y-1.5">
				<p>
					Member {member.memberNumber}
					{member.joinDate ? <> · joined {formatDay(member.joinDate)}</> : null}
				</p>
				<h1 className="text-2xl font-bold">{memberNameOrNumber(member)}</h1>
				<p className="flex flex-wrap gap-x-6 gap-y-1">
					<span>
						{member.address
							? formatAddressOnOneLine(member.address)
							: "No address"}
					</span>
					{phones.length === 0 ? (
						<span>No phone</span>
					) : (
						phones.map(({ kind, number }) => (
							<span key={kind} className="whitespace-nowrap">
								{number} ({kind})
							</span>
						))
					)}
					<span className="break-all">{member.email ?? "No email"}</span>
					<Link
						to="/members/$memberNumber/edit"
						params={{ memberNumber: String(member.memberNumber) }}
					>
						Edit details
					</Link>
				</p>
			</div>
			<Card className="gap-2">
				<CardHeader>
					<CardTitle>Balance</CardTitle>
				</CardHeader>
				<CardContent className="space-y-2">
					<p className="font-bold tabular-nums">
						{formatBalance(member.balance)}
					</p>
					<Button variant="link" type="button" onClick={onBalanceEntries}>
						Balance entries
					</Button>
				</CardContent>
			</Card>
		</header>
	);
}

/**
 * Someone else's visit, open and holding something, so the page has no visit of its own: Back to
 * it opens their page, Move it here makes it the Member's, keeping only its Copies going out, and
 * Discard visit leaves this one free to start the Member's.
 */
function SomeoneElsesVisit({
	visit,
	member,
	here,
	onMove,
	onDiscard,
}: {
	visit: OpenVisit;
	/** Whose it is. */
	member: VisitMember;
	/** The Member whose page it is. */
	here: VisitMember;
	onMove: () => void;
	onDiscard: () => void;
}) {
	return (
		<Alert role="status">
			<AlertDescription className="gap-3">
				<p>
					A visit for someone else,{" "}
					<span className="font-semibold">{memberNameAndNumber(member)}</span>,
					is open. Go back to it, move it here, or discard it to start one here.
				</p>
				<div className="flex flex-wrap gap-2">
					<Button asChild variant="outline">
						<Link
							to="/members/$memberNumber"
							params={{ memberNumber: String(member.memberNumber) }}
						>
							Back to it
						</Link>
					</Button>
					<MoveVisitHere
						visit={visit}
						from={member}
						to={here}
						onMove={onMove}
					/>
					<DiscardVisit visit={visit} onDiscard={onDiscard} />
				</div>
			</AlertDescription>
		</Alert>
	);
}

/** A Copy the Member has Out that's Overdue, and its Overdue fee so far: nothing if it isn't. */
function OverdueBanner({ copy }: { copy: CopyOut }) {
	const { overdue, dueDate } = copy;
	if (!overdue || !dueDate) {
		return null;
	}
	return (
		<Alert variant="overdue" role="status">
			<AlertDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
				<Badge variant="overdue">Overdue</Badge>
				<span>
					<span className="font-semibold">{copy.titleName}</span>{" "}
					<span className="whitespace-nowrap">{copy.copyLabel}</span> was due{" "}
					{formatDay(dueDate)}. {overdue.days}{" "}
					{overdue.days === 1 ? "day" : "days"} Overdue,{" "}
					{overdue.feePence === 0 ? (
						"no Overdue fee yet."
					) : (
						<>
							Overdue fee so far{" "}
							<span className="font-semibold tabular-nums">
								{formatPence(overdue.feePence)}
							</span>
							.
						</>
					)}
				</span>
			</AlertDescription>
		</Alert>
	);
}

/** A record section's heading, with what to know about the list on the right. */
function RecordHeading({
	children,
	hint,
}: {
	children: string;
	hint?: string;
}) {
	return (
		<div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
			{/* The tab names it, so only screen readers need the heading. */}
			<h2 className="sr-only">{children}</h2>
			{hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
		</div>
	);
}

function RentalHistory({
	rentals,
	copiesOut,
}: {
	rentals: Rental[];
	copiesOut: CopyOut[];
}) {
	// How Overdue each Rental still Out is, by its Copy label.
	const overdue = new Map(
		copiesOut.map((copy) => [copy.copyLabel, copy.overdue]),
	);

	return (
		<section id="rental-history" className="scroll-mt-4">
			<RecordHeading
				hint={
					rentals.length === 0
						? undefined
						: `All ${rentals.length === 1 ? "1 Rental" : `${rentals.length.toLocaleString("en-GB")} Rentals`}, newest first, on one page. Ctrl+F finds a Title.`
				}
			>
				Rental history
			</RecordHeading>
			{rentals.length === 0 ? (
				<p className="text-muted-foreground">No Rentals yet.</p>
			) : (
				<Table className="[&_td]:align-top">
					<TableHeader>
						<TableRow>
							<TableHead>Out</TableHead>
							<TableHead>Title</TableHead>
							<TableHead>Copy label</TableHead>
							<TableHead>Due</TableHead>
							<TableHead>Ended</TableHead>
							<TableHead>How it ended</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{rentals.map((rental, index) => (
							// The Rentals never change order on the page, so their places are their keys.
							// biome-ignore lint/suspicious/noArrayIndexKey: see above
							<TableRow key={index}>
								<TableCell>{formatShortDay(rental.outDate)}</TableCell>
								<TableCell className="min-w-48 whitespace-normal">
									{rental.titleName}
									{rental.notes.map((note, noteIndex) => (
										<p
											// biome-ignore lint/suspicious/noArrayIndexKey: as for the Rentals
											key={noteIndex}
											className="whitespace-pre-line text-muted-foreground"
										>
											{note.text}
										</p>
									))}
								</TableCell>
								<TableCell>{rental.copyLabel ?? "Unknown"}</TableCell>
								<TableCell>
									{rental.dueDate ? formatShortDay(rental.dueDate) : "None"}
								</TableCell>
								<TableCell>
									{rental.ending === "returned" && rental.returnedDate
										? formatShortDay(rental.returnedDate)
										: null}
								</TableCell>
								<TableCell>
									<RentalEnding
										rental={rental}
										overdueDays={
											rental.copyLabel === null
												? undefined
												: overdue.get(rental.copyLabel)?.days
										}
									/>
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			)}
		</section>
	);
}

/**
 * How a Rental ended, as a Badge: still Out, and how Overdue if it is, returned, late or not, or
 * Never returned.
 */
function RentalEnding({
	rental,
	overdueDays,
}: {
	rental: Rental;
	/** How many days Overdue it is today, if it's Out and Overdue. */
	overdueDays: number | undefined;
}) {
	switch (rental.ending) {
		case null:
			return overdueDays ? (
				<Badge variant="overdue">
					Out · {overdueDays} {overdueDays === 1 ? "day" : "days"} Overdue
				</Badge>
			) : (
				<Badge variant="info">Out</Badge>
			);
		case "returned":
			return (
				<Badge variant="outline">
					{rental.returnedDate &&
					rental.dueDate &&
					rental.returnedDate > rental.dueDate
						? "Returned late"
						: "Returned"}
				</Badge>
			);
		case "neverReturned":
			return <Badge variant="destructive">Never returned</Badge>;
	}
}

function BalanceEntries({ entries }: { entries: BalanceEntry[] }) {
	return (
		<section id="balance-entries" className="scroll-mt-4">
			<RecordHeading
				hint={
					entries.length === 0
						? undefined
						: "Newest first. Balance is what stood after each entry."
				}
			>
				Balance entries
			</RecordHeading>
			{entries.length === 0 ? (
				<p className="text-muted-foreground">No Balance entries.</p>
			) : (
				<Table className="[&_td]:align-top">
					<TableHeader>
						<TableRow>
							<TableHead>Date</TableHead>
							<TableHead>Entry</TableHead>
							<TableHead>What for</TableHead>
							<TableHead className="text-right">Amount</TableHead>
							<TableHead className="text-right">Balance</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{entries.map((entry, index) => (
							// The entries never change order on the page, so their places are their keys.
							<TableRow
								// biome-ignore lint/suspicious/noArrayIndexKey: see above
								key={index}
								className={cn(index === 0 && "font-semibold")}
							>
								<TableCell>{formatShortDay(entry.date)}</TableCell>
								<TableCell>{entryName(entry)}</TableCell>
								<TableCell className="min-w-48 whitespace-normal">
									<EntryFor entry={entry} />
								</TableCell>
								<TableCell className="text-right tabular-nums">
									{formatPenceChange(entry.amountPence)}
								</TableCell>
								<TableCell className="text-right tabular-nums">
									{formatBalance(entry.balanceAfter)}
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			)}
		</section>
	);
}

/** What kind of Balance entry it was, as Staff read it. */
function entryName(entry: BalanceEntry): string {
	switch (entry.kind) {
		case "opening":
			return "Opening";
		case "charge":
			return "Charge";
		case "payment":
			return entry.amountPence < 0 ? "Refund" : "Payment";
		case "adjustment":
			return "Adjustment";
	}
}

/** What a Balance entry was for: the Rental it charged for, the Balance carried over, its note. */
function EntryFor({ entry }: { entry: BalanceEntry }) {
	return (
		<>
			{entry.kind === "opening" ? (
				<p>Balance carried over from the old system</p>
			) : entry.rental ? (
				<p>
					Rental: {entry.rental.titleName}
					{entry.rental.copyLabel ? <> {entry.rental.copyLabel}</> : null}
				</p>
			) : null}
			{entry.note ? (
				<p className="font-normal whitespace-pre-line text-muted-foreground">
					{entry.note}
				</p>
			) : null}
		</>
	);
}
