import {
	createFileRoute,
	Link,
	notFound,
	useNavigate,
} from "@tanstack/react-router";
import { MemberForm } from "#/components/memberForm";
import { useStaffFn } from "#/components/useStaffFn";
import { memberName } from "#/lib/format";
import { parseMemberNumber } from "#/lib/memberNumber";
import { memberPage, updateMember } from "#/server/staff/members";

/** Changing a Member's name, address, mobile and email. Their Member number never changes. */
export const Route = createFileRoute(
	"/admin/_staff/members/$memberNumber_/edit",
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
	const update = useStaffFn(updateMember);
	const memberPageLink = {
		to: "/admin/members/$memberNumber",
		params: { memberNumber: String(member.memberNumber) },
	} as const;

	return (
		<article className="space-y-6">
			<header>
				<h1 className="text-3xl font-bold">{memberName(member)}</h1>
				<p className="text-muted-foreground">Member {member.memberNumber}</p>
			</header>
			<MemberForm
				member={{
					memberNumber: member.memberNumber,
					forenames: member.forenames ?? "",
					surname: member.surname ?? "",
					address: member.address ?? "",
					mobilePhone: member.mobilePhone ?? "",
					email: member.email ?? "",
				}}
				adding={false}
				saveLabel="Save details"
				cancel={
					<Link
						{...memberPageLink}
						className="text-sm underline underline-offset-4"
					>
						Cancel
					</Link>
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
