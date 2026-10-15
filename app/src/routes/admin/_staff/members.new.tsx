import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { MemberForm } from "#/components/memberForm";
import { addMember, suggestedMemberNumber } from "#/server/staff/members";
import { isStaffRefusal } from "#/server/staff/refusal";

/** Adding a Member, with the next Member number suggested, so they can rent on their first visit. */
export const Route = createFileRoute("/admin/_staff/members/new")({
	loader: () => suggestedMemberNumber(),
	component: AddMember,
});

function AddMember() {
	const suggested = Route.useLoaderData();
	const navigate = useNavigate();
	const add = useServerFn(addMember);

	return (
		<article className="space-y-6">
			<h1 className="text-3xl font-bold">Add a Member</h1>
			<MemberForm
				member={{
					memberNumber: suggested,
					forenames: "",
					surname: "",
					address: "",
					mobilePhone: "",
					email: "",
				}}
				memberNumberEditable
				saveLabel="Add Member"
				cancel={
					<Link to="/admin" className="text-sm underline underline-offset-4">
						Cancel
					</Link>
				}
				onSave={async (member) => {
					try {
						const outcome = await add({ data: member });
						if (!outcome.added) {
							return `Another Member has number ${member.memberNumber}. Give this Member another.`;
						}
						await navigate({
							to: "/admin/members/$memberNumber",
							params: { memberNumber: String(outcome.memberNumber) },
						});
					} catch (error) {
						if (isStaffRefusal(error)) {
							await navigate({ to: "/admin/signed-out" });
						} else {
							throw error;
						}
					}
				}}
			/>
		</article>
	);
}
