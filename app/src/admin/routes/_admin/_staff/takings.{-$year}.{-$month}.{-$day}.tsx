import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { PageHeading } from "#/admin/components/pageHeading";
import { Button } from "#/admin/components/ui/button";
import { ArrowLeftGlyph, ArrowRightGlyph } from "#/admin/components/ui/glyphs";
import {
	Table,
	TableBody,
	TableCell,
	TableFooter,
	TableHead,
	TableHeader,
	TableRow,
} from "#/admin/components/ui/table";
import {
	formatPence,
	formatPeriod,
	memberNameOrNumber,
} from "#/admin/lib/format";
import {
	addressOf,
	type Period,
	periodFromAddress,
	periodsAbove,
} from "#/admin/lib/period";
import { takings } from "#/admin/server/staff/takings";
import type {
	PeriodTakings,
	TakenPayment,
} from "#/admin/server/staff/takings.server";

/**
 * What the shop took: today's Takings, or a day's, a month's or a year's up to today, from its
 * address, such as /takings/2026/10/23. A year lists its months and a month its days, each opening
 * from there, and a day each payment taken on it.
 */
export const Route = createFileRoute(
	"/_admin/_staff/takings/{-$year}/{-$month}/{-$day}",
)({
	loader: async ({ params: { year, month, day } }) => {
		let period: Period | null = null;
		if (year !== undefined) {
			period = periodFromAddress({ year, month, day });
			if (period === null) {
				throw notFound();
			}
		}
		const taken = await takings({ data: { period } });
		if (!taken) {
			throw notFound();
		}
		return taken;
	},
	component: TakingsPage,
	notFoundComponent: NoSuchPeriod,
});

function NoSuchPeriod() {
	return (
		<p>
			There are no Takings for that address: give a year, a month or a day up to
			today, such as <code>/takings/2026/10/23</code>.
		</p>
	);
}

function TakingsPage() {
	const taken = Route.useLoaderData();

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<nav aria-label="Periods above" className="flex items-center gap-1">
					{periodsAbove(taken.period).map((above) => (
						<span key={above} className="flex items-center gap-1">
							<PeriodLink period={above} />
							<span aria-hidden="true">›</span>
						</span>
					))}
					<span aria-current="page">{formatPeriod(taken.period)}</span>
				</nav>
				<div className="flex gap-1">
					<MoveButton to={taken.previous} rel="prev">
						<ArrowLeftGlyph />
						Previous {taken.kind}
					</MoveButton>
					<MoveButton to={taken.next} rel="next">
						Next {taken.kind}
						<ArrowRightGlyph />
					</MoveButton>
				</div>
			</div>
			<PageHeading
				aside={
					taken.kind === "day"
						? "Payments less refunds. Newest first."
						: "Payments less refunds, by days in Bristol."
				}
			>
				Takings {taken.kind === "day" ? "on" : "in"}{" "}
				{formatPeriod(taken.period)}:{" "}
				<span className="tabular-nums">{formatPence(taken.totalPence)}</span>
			</PageHeading>
			{taken.kind === "day" ? (
				<Payments payments={taken.payments} totalPence={taken.totalPence} />
			) : (
				<Breakdown
					kind={taken.kind}
					periods={taken.periods}
					totalPence={taken.totalPence}
				/>
			)}
		</div>
	);
}

/** A link to the Takings over a period. */
function PeriodLink({ period }: { period: Period }) {
	return (
		<Link
			to="/takings/{-$year}/{-$month}/{-$day}"
			params={addressOf(period)}
			className="underline underline-offset-4"
		>
			{formatPeriod(period)}
		</Link>
	);
}

/** A button to the period before or after, greyed out when there is none to move to. */
function MoveButton({
	to,
	rel,
	children,
}: {
	to: Period | null;
	rel: "prev" | "next";
	children: ReactNode;
}) {
	if (to === null) {
		return (
			<Button variant="outline" size="sm" disabled>
				{children}
			</Button>
		);
	}
	return (
		<Button asChild variant="outline" size="sm">
			<Link
				to="/takings/{-$year}/{-$month}/{-$day}"
				params={addressOf(to)}
				rel={rel}
			>
				{children}
			</Link>
		</Button>
	);
}

/** A year's months or a month's days, each with what was taken in it, and the total. */
function Breakdown({
	kind,
	periods,
	totalPence,
}: {
	kind: "year" | "month";
	periods: PeriodTakings[];
	totalPence: number;
}) {
	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead>{kind === "year" ? "Month" : "Day"}</TableHead>
					<TableHead className="text-right">Takings</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{periods.map((within) => (
					<TableRow key={within.period}>
						<TableCell>
							<PeriodLink period={within.period} />
						</TableCell>
						<TableCell className="text-right tabular-nums">
							{formatPence(within.totalPence)}
						</TableCell>
					</TableRow>
				))}
			</TableBody>
			<TableFooter>
				<TableRow>
					<TableCell>Total</TableCell>
					<TableCell className="text-right tabular-nums">
						{formatPence(totalPence)}
					</TableCell>
				</TableRow>
			</TableFooter>
		</Table>
	);
}

/** Each payment taken on a day, newest first, and the total. */
function Payments({
	payments,
	totalPence,
}: {
	payments: TakenPayment[];
	totalPence: number;
}) {
	if (payments.length === 0) {
		return <p className="text-muted-foreground">Nothing was taken.</p>;
	}
	return (
		<Table className="[&_td]:align-top">
			<TableHeader>
				<TableRow>
					<TableHead>Time</TableHead>
					<TableHead>Member</TableHead>
					<TableHead>Member no.</TableHead>
					<TableHead>Entry</TableHead>
					<TableHead>Note</TableHead>
					<TableHead className="text-right">Amount</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{payments.map((payment, index) => (
					// The payments never change order on the page, so their places are their keys.
					// biome-ignore lint/suspicious/noArrayIndexKey: see above
					<TableRow key={index}>
						<TableCell className="tabular-nums">{payment.time}</TableCell>
						<TableCell className="min-w-32 whitespace-normal">
							<Link
								to="/members/$memberNumber"
								params={{
									memberNumber: String(payment.member.memberNumber),
								}}
								className="underline underline-offset-4"
							>
								{memberNameOrNumber(payment.member)}
							</Link>
						</TableCell>
						<TableCell className="tabular-nums">
							{payment.member.memberNumber}
						</TableCell>
						<TableCell>
							{payment.amountPence < 0 ? "Refund" : "Payment"}
						</TableCell>
						<TableCell className="min-w-48 whitespace-normal">
							{payment.note}
						</TableCell>
						<TableCell className="text-right tabular-nums">
							{formatPence(payment.amountPence)}
						</TableCell>
					</TableRow>
				))}
			</TableBody>
			<TableFooter>
				<TableRow>
					<TableCell colSpan={5}>Total</TableCell>
					<TableCell className="text-right tabular-nums">
						{formatPence(totalPence)}
					</TableCell>
				</TableRow>
			</TableFooter>
		</Table>
	);
}
