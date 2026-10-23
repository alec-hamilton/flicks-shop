import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { MemberForm } from "#/admin/components/memberForm";
import { PageHeading } from "#/admin/components/pageHeading";
import { Button } from "#/admin/components/ui/button";
import { useStaffFn } from "#/admin/components/useStaffFn";
import { formatDay } from "#/admin/lib/format";
import { today } from "#/admin/server/staff/counter";
import { addMember, suggestedMemberNumber } from "#/admin/server/staff/members";

/** Adding a Member, with the next Member number suggested, so they can rent on their first visit. */
export const Route = createFileRoute("/_admin/_staff/members/new")({
	loader: async () => {
		const [suggested, joinDate] = await Promise.all([
			suggestedMemberNumber(),
			today(),
		]);
		return { suggested, joinDate };
	},
	component: AddMember,
});

function AddMember() {
	const { suggested, joinDate } = Route.useLoaderData();
	const navigate = useNavigate();
	const add = useStaffFn(addMember, "Couldn't add the Member");

	return (
		<article className="space-y-6">
			<PageHeading>Add a Member</PageHeading>
			<MemberForm
				member={{
					memberNumber: suggested,
					forenames: "",
					surname: "",
					address: "",
					homePhone: "",
					workPhone: "",
					mobilePhone: "",
					email: "",
				}}
				adding
				saveLabel="Add Member and start their visit"
				footnote={`Joins today, ${formatDay(joinDate)}.`}
				cancel={
					<Button asChild variant="outline">
						<Link to="/">Cancel</Link>
					</Button>
				}
				onSave={async (member) => {
					const outcome = await add({ data: member });
					if (outcome === undefined) {
						return;
					}
					if (!outcome.added) {
						return `Another Member has number ${member.memberNumber}. Give this Member another.`;
					}
					await navigate({
						to: "/members/$memberNumber",
						params: { memberNumber: String(outcome.memberNumber) },
					});
				}}
			/>
		</article>
	);
}
