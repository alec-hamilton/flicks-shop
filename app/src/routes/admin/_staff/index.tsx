import { useForm } from "@tanstack/react-form";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { memberName } from "#/lib/format";
import type {
	MemberMatch,
	MemberSearch,
} from "#/server/staff/memberDirectory.server";
import { findMember } from "#/server/staff/members";
import { isStaffRefusal } from "#/server/staff/refusal";

/**
 * The home screen: find a Member by Member number, or by words of their name, address, email or
 * phone number. One match opens that Member; several are listed to pick from.
 */
export const Route = createFileRoute("/admin/_staff/")({ component: Home });

/** What a search that didn't open a Member shows, and what was typed for it. */
type Results = {
	query: string;
	search: Exclude<MemberSearch, { found: "one" }>;
};

function Home() {
	const navigate = useNavigate();
	const find = useServerFn(findMember);
	const [results, setResults] = useState<Results | null>(null);
	const form = useForm({
		defaultValues: { query: "" },
		onSubmit: async ({ value }) => {
			setResults(null);
			try {
				const search = await find({ data: { query: value.query } });
				if (search.found === "one") {
					await navigate({
						to: "/admin/members/$memberNumber",
						params: { memberNumber: String(search.memberNumber) },
					});
				} else {
					setResults({ query: value.query.trim(), search });
				}
			} catch (error) {
				if (isStaffRefusal(error)) {
					await navigate({ to: "/admin/signed-out" });
				} else {
					throw error;
				}
			}
		},
	});

	return (
		<div className="space-y-6">
			<form
				onSubmit={(event) => {
					event.preventDefault();
					void form.handleSubmit();
				}}
				className="max-w-md space-y-3"
			>
				<form.Field
					name="query"
					validators={{
						onSubmit: ({ value }) =>
							value.trim() === ""
								? "Type a Member number or words to find a Member by."
								: undefined,
					}}
				>
					{(field) => (
						<>
							<Label htmlFor={field.name}>Find a Member</Label>
							<div className="flex gap-2">
								<Input
									id={field.name}
									name={field.name}
									autoComplete="off"
									autoFocus
									aria-describedby={`${field.name}-hint`}
									value={field.state.value}
									onBlur={field.handleBlur}
									onChange={(event) => field.handleChange(event.target.value)}
									aria-invalid={field.state.meta.errors.length > 0}
								/>
								<form.Subscribe selector={(state) => state.isSubmitting}>
									{(isSubmitting) => (
										<Button type="submit" disabled={isSubmitting}>
											Find
										</Button>
									)}
								</form.Subscribe>
							</div>
							<p
								id={`${field.name}-hint`}
								className="text-sm text-muted-foreground"
							>
								Member number, or any words of their name, address, email or
								phone number.
							</p>
							{field.state.meta.errors.map((error) => (
								<p key={error} className="text-sm text-destructive">
									{error}
								</p>
							))}
						</>
					)}
				</form.Field>
			</form>
			{results ? <Results {...results} /> : null}
			<p>
				<Link
					to="/admin/members/new"
					className="text-sm underline underline-offset-4"
				>
					Add a Member
				</Link>
			</p>
		</div>
	);
}

function Results({ query, search }: Results) {
	switch (search.found) {
		case "none":
			return (
				<output className="block text-sm">No Member matches “{query}”.</output>
			);
		case "tooMany":
			return (
				<output className="block text-sm">
					Too many Members match “{query}” to list. Add more of their name,
					address, email or phone number to narrow the search.
				</output>
			);
		case "several":
			return <Matches query={query} members={search.members} />;
	}
}

function Matches({
	query,
	members,
}: {
	query: string;
	members: MemberMatch[];
}) {
	return (
		<section>
			<h2 className="mb-2 text-sm text-muted-foreground">
				{members.length} Members match “{query}”
			</h2>
			<table className="w-full text-left">
				<thead className="text-sm text-muted-foreground">
					<tr>
						<th className="py-1 font-medium">Member</th>
						<th className="py-1 font-medium">Name</th>
						<th className="py-1 font-medium">Address</th>
						<th className="py-1 font-medium">Phone</th>
					</tr>
				</thead>
				<tbody>
					{members.map((member) => (
						<tr key={member.memberNumber} className="border-t align-top">
							<td className="py-2 pr-4">
								<Link
									to="/admin/members/$memberNumber"
									params={{ memberNumber: String(member.memberNumber) }}
									className="font-medium underline underline-offset-4"
								>
									{member.memberNumber}
								</Link>
							</td>
							<td className="py-2 pr-4">{memberName(member)}</td>
							<td className="py-2 pr-4">
								{/* One line per Member, so the list stays easy to scan. */}
								{member.address
									?.split(/\s*\n\s*/)
									.filter(Boolean)
									.join(", ")}
							</td>
							<td className="py-2">
								{member.phones.map((phone) => (
									<div key={phone}>{phone}</div>
								))}
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</section>
	);
}
