import { Link } from "@tanstack/react-router";
import { memberName } from "#/admin/lib/format";

/**
 * Who has a list's Copy: their name, opening their page, with their Member number beneath, or
 * the number alone, opening it, for a Member with no name.
 */
export function MemberNameAndNumber({
	member,
}: {
	member: {
		memberNumber: number;
		forenames: string | null;
		surname: string | null;
	};
}) {
	const name = memberName(member);

	return (
		<>
			<Link
				to="/members/$memberNumber"
				params={{ memberNumber: String(member.memberNumber) }}
				className="font-medium underline underline-offset-4"
			>
				{name || `Member ${member.memberNumber}`}
			</Link>
			{name ? (
				<div className="text-muted-foreground">{member.memberNumber}</div>
			) : null}
		</>
	);
}
