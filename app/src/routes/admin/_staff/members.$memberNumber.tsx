import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { z } from "zod";
import { NotesByDate, writtenOn } from "#/components/notes";
import { Alert, AlertDescription } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import {
	Card,
	CardAction,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { Visit } from "#/components/visit";
import {
	formatAddressOnOneLine,
	formatBalance,
	formatDay,
	formatPence,
	formatPenceChange,
	formatShortDay,
	memberNameOrNumber,
	phonesOf,
} from "#/lib/format";
import { parseMemberNumber } from "#/lib/memberNumber";
import { cn } from "#/lib/utils";
import type {
	CopyOut,
	MemberPage as MemberPageData,
	Rental,
} from "#/server/staff/memberDirectory.server";
import { memberPage } from "#/server/staff/members";
import type { BalanceEntry } from "#/server/staff/money.server";
import type { Note } from "#/server/staff/notes.server";

/**
 * A Member's page: who they are and their Balance, their visit to the counter with the Copies they
 * have Out and their latest notes beside it, then their whole rental history, their Balance entries
 * and every note about them, with links to each. With `?return=<Copy label>`, as the home screen
 * opens it, that Copy Out is ticked back in.
 */
export const Route = createFileRoute("/admin/_staff/members/$memberNumber")({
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

function MemberPage() {
	const member = Route.useLoaderData();
	const { return: returning } = Route.useSearch();

	return (
		<article className="space-y-5">
			<MemberHeader member={member} />
			<SectionLinks member={member} />

			<div id="visit" className="scroll-mt-4 space-y-5">
				{member.copiesOut.some((copy) => copy.overdue) ? (
					<div className="space-y-2">
						{member.copiesOut.map((copy) => (
							<OverdueBanner key={copy.copyLabel} copy={copy} />
						))}
					</div>
				) : null}

				{/* Keyed by the Member, so one Member's visit never carries over to another's page. */}
				<Visit
					key={member.memberNumber}
					memberNumber={member.memberNumber}
					copiesOut={member.copiesOut}
					today={member.today}
					returning={member.copiesOut.find(
						(copy) => copy.copyLabel === returning,
					)}
					balance={member.balance}
					notes={<LatestNotes notes={member.notes} />}
				/>
			</div>

			<div className="space-y-8 pt-4">
				<RentalHistory
					rentals={member.rentalHistory}
					copiesOut={member.copiesOut}
				/>
				<BalanceEntries entries={member.balanceEntries} />
				<AllNotes notes={member.notes} />
			</div>
		</article>
	);
}

/**
 * Who the Member is: their Member number and the day they joined, their name, how to reach them on
 * one line, and their Balance beside it.
 */
function MemberHeader({ member }: { member: MemberPageData }) {
	const phones = phonesOf(member);

	return (
		<header className="flex flex-wrap items-start justify-between gap-x-10 gap-y-5">
			<div className="min-w-0 flex-[1_1_32rem] space-y-1.5">
				<p className="text-sm text-muted-foreground">
					Member <span className="font-mono">{member.memberNumber}</span>
					{member.joinDate ? <> · joined {formatDay(member.joinDate)}</> : null}
				</p>
				<h1 className="text-3xl font-bold">{memberNameOrNumber(member)}</h1>
				<p className="flex flex-wrap gap-x-6 gap-y-1 text-muted-foreground">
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
								<span className="font-mono">{number}</span> ({kind})
							</span>
						))
					)}
					<span className="break-all">{member.email ?? "No email"}</span>
					<Link
						to="/admin/members/$memberNumber/edit"
						params={{ memberNumber: String(member.memberNumber) }}
						className="text-foreground underline underline-offset-4"
					>
						Edit details
					</Link>
				</p>
			</div>
			<Card className="min-w-56 gap-2 py-4">
				<CardHeader className="px-5">
					<CardDescription>Balance</CardDescription>
					<CardTitle className="text-2xl tabular-nums">
						{formatBalance(member.balance)}
					</CardTitle>
				</CardHeader>
				<CardContent className="px-5">
					<a
						href="#balance-entries"
						className="text-sm underline underline-offset-4"
					>
						Balance entries
					</a>
				</CardContent>
			</Card>
		</header>
	);
}

/** Links to the parts of the page: the visit, then the records under it. */
function SectionLinks({ member }: { member: MemberPageData }) {
	const links = [
		["visit", "Visit"],
		["rental-history", `Rental history (${member.rentalHistory.length})`],
		["balance-entries", "Balance entries"],
		["notes", `Notes (${member.notes.length})`],
	] as const;

	return (
		<nav aria-label="Member" className="flex flex-wrap gap-1 border-b">
			{links.map(([id, text]) => (
				<a
					key={id}
					href={`#${id}`}
					className={cn(
						"-mb-px border-b-2 px-3.5 py-2.5 text-sm",
						id === "visit"
							? "border-foreground font-semibold"
							: "border-transparent text-muted-foreground hover:text-foreground",
					)}
				>
					{text}
				</a>
			))}
		</nav>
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
					<span className="font-mono whitespace-nowrap">{copy.copyLabel}</span>{" "}
					was due {formatDay(dueDate)}. {overdue.days}{" "}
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

/** The Member's latest notes, beside the visit, with a link to them all. */
function LatestNotes({ notes }: { notes: Note[] }) {
	return (
		<Card>
			<CardHeader className="border-b">
				<CardTitle className="text-lg">
					<h2>Notes</h2>
				</CardTitle>
				{notes.length > 2 ? (
					<CardAction>
						<a href="#notes" className="text-sm underline underline-offset-4">
							All {notes.length}
						</a>
					</CardAction>
				) : null}
			</CardHeader>
			<CardContent className="space-y-3 text-sm">
				{notes.length === 0 ? (
					<p className="text-muted-foreground">No notes.</p>
				) : (
					notes.slice(0, 2).map((note, index) => (
						// The notes never change order on the page, so their places are their keys.
						// biome-ignore lint/suspicious/noArrayIndexKey: see above
						<div key={index}>
							<p className="whitespace-pre-line">{note.text}</p>
							<p className="text-muted-foreground">{writtenOn(note)}</p>
						</div>
					))
				)}
			</CardContent>
		</Card>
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
			<h2 className="text-xl font-semibold">{children}</h2>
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
				<div className="rounded-md border bg-card">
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
									<TableCell className="font-mono">
										{rental.copyLabel ?? "Unknown"}
									</TableCell>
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
				</div>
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
				<div className="rounded-md border bg-card">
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
				</div>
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
					{entry.rental.copyLabel ? (
						<>
							{" "}
							<span className="font-mono">{entry.rental.copyLabel}</span>
						</>
					) : null}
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

function AllNotes({ notes }: { notes: Note[] }) {
	return (
		<section id="notes" className="scroll-mt-4">
			<RecordHeading>Notes</RecordHeading>
			{notes.length === 0 ? (
				<p className="text-muted-foreground">No notes.</p>
			) : (
				<Card className="gap-0 py-0">
					<NotesByDate notes={notes} />
				</Card>
			)}
		</section>
	);
}
