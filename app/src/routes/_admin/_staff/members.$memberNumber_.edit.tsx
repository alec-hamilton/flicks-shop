import {
	createFileRoute,
	Link,
	notFound,
	useNavigate,
} from "@tanstack/react-router";
import { MemberForm } from "#/components/memberForm";
import { PageHeading } from "#/components/pageHeading";
import { Button } from "#/components/ui/button";
import { useStaffFn } from "#/components/useStaffFn";
import { memberNameOrNumber } from "#/lib/format";
import { parseMemberNumber } from "#/lib/memberNumber";
import { memberPage, updateMember } from "#/server/staff/members";

/** Changing a Member's name, address, phones and email. Their Member number never changes. */
export const Route = createFileRoute(
	"/_admin/_staff/members/$memberNumber_/edit",
)({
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
	component: EditMember,
	notFoundComponent: NoSuchMember,
});

function NoSuchMember() {
	const { memberNumber } = Route.useParams();
	return <p>No Member has number {memberNumber}.</p>;
}

function EditMember() {
	const member = Route.useLoaderData();
	const navigate = useNavigate();
	const update = useStaffFn(updateMember, "Couldn't save the Member");
	const memberPageLink = {
		to: "/members/$memberNumber",
		params: { memberNumber: String(member.memberNumber) },
	} as const;

	return (
		<article className="space-y-6">
			<PageHeading>{memberNameOrNumber(member)}</PageHeading>
			<MemberForm
				member={{
					memberNumber: member.memberNumber,
					forenames: member.forenames ?? "",
					surname: member.surname ?? "",
					address: member.address ?? "",
					homePhone: member.homePhone ?? "",
					workPhone: member.workPhone ?? "",
					mobilePhone: member.mobilePhone ?? "",
					email: member.email ?? "",
				}}
				adding={false}
				saveLabel="Save"
				footnote="No delete: Members are kept for good."
				cancel={
					<Button asChild variant="outline">
						<Link {...memberPageLink}>Cancel</Link>
					</Button>
				}
				onSave={async (details) => {
					const outcome = await update({ data: details });
					if (outcome === undefined) {
						return;
					}
					if (!outcome.updated) {
						return `No Member has number ${member.memberNumber}.`;
					}
					await navigate(memberPageLink);
				}}
			/>
		</article>
	);
}
