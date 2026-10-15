import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { formatDay, formatPence, memberName } from "#/lib/format";
import { parseMemberNumber } from "#/lib/memberNumber";
import type { Balance } from "#/server/staff/memberDirectory.server";
import { memberPage } from "#/server/staff/members";

/** A Member's page: their details, their Balance and the Copies they have Out. */
export const Route = createFileRoute("/admin/_staff/members/$memberNumber")({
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
	const phones = [
		["Mobile", member.mobilePhone],
		["Home", member.homePhone],
		["Work", member.workPhone],
	].filter((phone): phone is [string, string] => phone[1] !== null);

	return (
		<article className="space-y-8">
			<header>
				<h1 className="text-3xl font-bold">{memberName(member)}</h1>
				<p className="text-muted-foreground">Member {member.memberNumber}</p>
			</header>

			<section aria-label="Balance">
				<BalanceLine balance={member.balance} />
			</section>

			<section>
				<h2 className="mb-2 text-xl font-semibold">Out</h2>
				{member.copiesOut.length === 0 ? (
					<p className="text-muted-foreground">Nothing Out.</p>
				) : (
					<table className="w-full text-left">
						<thead className="text-sm text-muted-foreground">
							<tr>
								<th className="py-1 font-medium">Title</th>
								<th className="py-1 font-medium">Copy label</th>
								<th className="py-1 font-medium">Due</th>
							</tr>
						</thead>
						<tbody>
							{member.copiesOut.map((copy) => (
								<tr key={copy.copyLabel} className="border-t">
									<td className="py-2">{copy.titleName}</td>
									<td className="py-2 font-mono">{copy.copyLabel}</td>
									<td className="py-2">
										{copy.dueDate ? formatDay(copy.dueDate) : "No due date"}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				)}
			</section>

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
		</article>
	);
}

function BalanceLine({ balance }: { balance: Balance }) {
	switch (balance.state) {
		case "owing":
			return (
				<p className="text-lg font-semibold text-destructive">
					Owes {formatPence(balance.pence)}
				</p>
			);
		case "inCredit":
			return (
				<p className="text-lg font-semibold">
					In credit {formatPence(balance.pence)}
				</p>
			);
		case "clear":
			return <p className="text-lg">Nothing owing</p>;
	}
}
