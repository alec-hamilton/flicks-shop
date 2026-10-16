import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { z } from "zod";
import { Visit } from "#/components/visit";
import type { Balance } from "#/lib/balance";
import {
	formatBalance,
	formatDay,
	formatPenceChange,
	formatShortDay,
	memberName,
} from "#/lib/format";
import { parseMemberNumber } from "#/lib/memberNumber";
import { cn } from "#/lib/utils";
import type {
	MemberPage as MemberPageData,
	Note,
	Rental,
} from "#/server/staff/memberDirectory.server";
import { memberPage } from "#/server/staff/members";
import type { BalanceEntry } from "#/server/staff/money.server";

/**
 * A Member's page: their Balance, their visit to the counter with the Copies they have Out, the
 * notes about them, their details, their Balance entries and their whole rental history. With
 * `?return=<Copy label>`, as the home screen opens it, that Copy Out is ticked back in.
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
		<article className="space-y-8">
			<header>
				<h1 className="text-3xl font-bold">{memberName(member)}</h1>
				<p className="text-muted-foreground">Member {member.memberNumber}</p>
			</header>

			<section aria-label="Balance">
				<BalanceLine balance={member.balance} />
			</section>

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
			/>

			<MemberNotes notes={member.notes} />
			<Details member={member} />
			<BalanceEntries entries={member.balanceEntries} />
			<RentalHistory rentals={member.rentalHistory} />
		</article>
	);
}

function BalanceLine({ balance }: { balance: Balance }) {
	return (
		<p
			className={cn(
				"text-lg",
				balance.state !== "clear" && "font-semibold",
				balance.state === "owing" && "text-destructive",
			)}
		>
			{formatBalance(balance)}
		</p>
	);
}

function MemberNotes({ notes }: { notes: Note[] }) {
	return (
		<section>
			<h2 className="mb-2 text-xl font-semibold">Notes</h2>
			{notes.length === 0 ? (
				<p className="text-muted-foreground">No notes.</p>
			) : (
				<ul className="space-y-2">
					{notes.map((note, index) => (
						// The notes never change order on the page, so their places are their keys.
						// biome-ignore lint/suspicious/noArrayIndexKey: see above
						<li key={index} className="border-l-2 pl-3">
							<p className="whitespace-pre-line">{note.text}</p>
							<p className="text-sm text-muted-foreground">
								{note.writtenDate
									? formatDay(note.writtenDate)
									: "Date unknown"}
							</p>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}

function Details({ member }: { member: MemberPageData }) {
	const phones = [
		["Mobile", member.mobilePhone],
		["Home", member.homePhone],
		["Work", member.workPhone],
	].filter((phone): phone is [string, string] => phone[1] !== null);

	return (
		<section>
			<div className="mb-2 flex items-baseline gap-4">
				<h2 className="text-xl font-semibold">Details</h2>
				<Link
					to="/admin/members/$memberNumber/edit"
					params={{ memberNumber: String(member.memberNumber) }}
					className="text-sm underline underline-offset-4"
				>
					Edit details
				</Link>
			</div>
			<dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2">
				<dt className="text-muted-foreground">Address</dt>
				<dd className="whitespace-pre-line">{member.address ?? "None"}</dd>
				<dt className="text-muted-foreground">Phone</dt>
				<dd>
					{phones.length === 0
						? "None"
						: phones.map(([kind, number]) => (
								<div key={kind}>
									{number}{" "}
									<span className="text-muted-foreground">({kind})</span>
								</div>
							))}
				</dd>
				<dt className="text-muted-foreground">Email</dt>
				<dd>{member.email ?? "None"}</dd>
				<dt className="text-muted-foreground">Joined</dt>
				<dd>{member.joinDate ? formatDay(member.joinDate) : "Unknown"}</dd>
			</dl>
		</section>
	);
}

function BalanceEntries({ entries }: { entries: BalanceEntry[] }) {
	return (
		<section>
			<h2 className="mb-2 text-xl font-semibold">Balance entries</h2>
			{entries.length === 0 ? (
				<p className="text-muted-foreground">No Balance entries.</p>
			) : (
				<table className="w-full text-left">
					<thead className="text-sm text-muted-foreground">
						<tr>
							<th className="py-1 font-medium">Date</th>
							<th className="py-1 font-medium">Entry</th>
							<th className="py-1 text-right font-medium">Amount</th>
							<th className="py-1 text-right font-medium">Balance</th>
						</tr>
					</thead>
					<tbody>
						{entries.map((entry, index) => (
							// The entries never change order on the page, so their places are their keys.
							// biome-ignore lint/suspicious/noArrayIndexKey: see above
							<tr key={index} className="border-t align-top">
								<td className="py-2 whitespace-nowrap">
									{formatShortDay(entry.date)}
								</td>
								<td className="py-2">
									{entryName(entry)}
									{entry.note && (
										<p className="text-sm whitespace-pre-line text-muted-foreground">
											{entry.note}
										</p>
									)}
								</td>
								<td className="py-2 text-right tabular-nums">
									{formatPenceChange(entry.amountPence)}
								</td>
								<td className="py-2 text-right tabular-nums">
									<span
										className={cn(
											entry.balanceAfter.state === "owing" &&
												"text-destructive",
										)}
									>
										{formatBalance(entry.balanceAfter)}
									</span>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</section>
	);
}

/** What a Balance entry was, as Staff read it. */
function entryName(entry: BalanceEntry): string {
	switch (entry.kind) {
		case "opening":
			return "Balance carried over from the old system";
		case "charge":
			return entry.rental
				? `Charge for ${entry.rental.titleName}${entry.rental.copyLabel ? `, ${entry.rental.copyLabel}` : ""}`
				: "Charge";
		case "payment":
			return entry.amountPence < 0 ? "Refund" : "Payment";
		case "adjustment":
			return "Adjustment";
	}
}

function RentalHistory({ rentals }: { rentals: Rental[] }) {
	return (
		<section>
			<h2 className="mb-2 text-xl font-semibold">
				Rental history{" "}
				<span className="text-base font-normal text-muted-foreground">
					({rentals.length} {rentals.length === 1 ? "Rental" : "Rentals"})
				</span>
			</h2>
			{rentals.length === 0 ? (
				<p className="text-muted-foreground">No Rentals yet.</p>
			) : (
				// Styled from the table, not each cell, as a Member may have thousands of Rentals.
				<table className="w-full text-left [&_td]:py-1.5 [&_td]:pr-2 [&_td]:align-top [&_td]:whitespace-nowrap [&_tbody_tr]:border-t">
					<thead className="text-sm text-muted-foreground">
						<tr>
							<th className="py-1 font-medium">Title</th>
							<th className="py-1 font-medium">Copy label</th>
							<th className="py-1 font-medium">Out</th>
							<th className="py-1 font-medium">Due</th>
							<th className="py-1 font-medium">Back</th>
						</tr>
					</thead>
					<tbody>
						{rentals.map((rental, index) => (
							// The Rentals never change order on the page, so their places are their keys.
							// biome-ignore lint/suspicious/noArrayIndexKey: see above
							<tr key={index}>
								<td className="whitespace-normal!">
									{rental.titleName}
									{rental.notes.map((note, noteIndex) => (
										<p
											// biome-ignore lint/suspicious/noArrayIndexKey: as for the Rentals
											key={noteIndex}
											className="text-sm whitespace-pre-line text-muted-foreground"
										>
											{note.text}
										</p>
									))}
								</td>
								<td className="font-mono">{rental.copyLabel ?? "Unknown"}</td>
								<td>{formatShortDay(rental.outDate)}</td>
								<td>
									{rental.dueDate ? formatShortDay(rental.dueDate) : "None"}
								</td>
								<td>
									<RentalEnding rental={rental} />
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</section>
	);
}

/** How a Rental ended: the day it came back, Never returned, or still Out. */
function RentalEnding({ rental }: { rental: Rental }) {
	switch (rental.ending) {
		case "returned":
			return rental.returnedDate
				? formatShortDay(rental.returnedDate)
				: "Returned";
		case "neverReturned":
			return <span className="text-destructive">Never returned</span>;
		case null:
			return <span className="font-semibold">Still Out</span>;
	}
}
