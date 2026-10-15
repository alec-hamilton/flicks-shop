import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { type FormEvent, useState } from "react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { findMember } from "#/server/staff/members";
import { isStaffRefusal } from "#/server/staff/refusal";

/** The home screen: type a Member number to open that Member. */
export const Route = createFileRoute("/admin/_staff/")({ component: Home });

function Home() {
	const navigate = useNavigate();
	const find = useServerFn(findMember);
	const [query, setQuery] = useState("");
	const [notFound, setNotFound] = useState<string | null>(null);
	const [finding, setFinding] = useState(false);

	async function submit(event: FormEvent) {
		event.preventDefault();
		setFinding(true);
		setNotFound(null);
		try {
			const search = await find({ data: { query } });
			if (search.found === "one") {
				await navigate({
					to: "/admin/members/$memberNumber",
					params: { memberNumber: String(search.memberNumber) },
				});
			} else {
				setNotFound(query.trim());
			}
		} catch (error) {
			if (isStaffRefusal(error)) {
				await navigate({ to: "/admin/signed-out" });
			} else {
				throw error;
			}
		} finally {
			setFinding(false);
		}
	}

	return (
		<form onSubmit={submit} className="max-w-sm space-y-3">
			<Label htmlFor="member-number">Member number</Label>
			<div className="flex gap-2">
				<Input
					id="member-number"
					inputMode="numeric"
					autoComplete="off"
					autoFocus
					value={query}
					onChange={(event) => setQuery(event.target.value)}
				/>
				<Button type="submit" disabled={finding || query.trim() === ""}>
					Find
				</Button>
			</div>
			{notFound !== null ? (
				<output className="block text-sm">
					No Member has number {notFound}.
				</output>
			) : null}
		</form>
	);
}
