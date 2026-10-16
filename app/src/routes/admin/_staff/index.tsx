import { useForm } from "@tanstack/react-form";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { useStaffFn } from "#/components/useStaffFn";
import { memberName } from "#/lib/format";
import { changeCopyState } from "#/server/staff/copies";
import { findCopyOut } from "#/server/staff/counter";
import type { CopyOutFound } from "#/server/staff/counter.server";
import type {
	MemberMatch,
	MemberSearch,
} from "#/server/staff/memberDirectory.server";
import { findMember } from "#/server/staff/members";

/**
 * The home screen: find a Member by Member number, or by words of their name, address, email or
 * phone number. One match opens that Member; several are listed to pick from. Or type a Copy
 * label to book it in: its Member's page opens with it ticked back in.
 */
export const Route = createFileRoute("/admin/_staff/")({ component: Home });

/** What a search that didn't open a Member shows, and what was typed for it. */
type Results = {
	query: string;
	search: Exclude<MemberSearch, { found: "one" }>;
};

function Home() {
	const navigate = useNavigate();
	const find = useStaffFn(findMember);
	const [results, setResults] = useState<Results | null>(null);
	const form = useForm({
		defaultValues: { query: "" },
		onSubmit: async ({ value }) => {
			setResults(null);
			const search = await find({ data: { query: value.query } });
			if (search === undefined) {
				return;
			}
			if (search.found === "one") {
				await navigate({
					to: "/admin/members/$memberNumber",
					params: { memberNumber: String(search.memberNumber) },
				});
			} else {
				setResults({ query: value.query.trim(), search });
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
			<BookIn />
		</div>
	);
}

/**
 * A Copy label typed to book its Copy in: opens the page of the Member it's Out to with it ticked
 * back in, so any Overdue fee is dealt with while they're there, or says why it can't.
 */
function BookIn() {
	const navigate = useNavigate();
	const find = useStaffFn(findCopyOut);
	const [notOut, setNotOut] = useState<Exclude<
		CopyOutFound,
		{ found: "out" }
	> | null>(null);
	const form = useForm({
		defaultValues: { label: "" },
		onSubmit: async ({ value }) => {
			setNotOut(null);
			const found = await find({ data: { label: value.label } });
			if (found === undefined) {
				return;
			}
			if (found.found === "out") {
				await navigate({
					to: "/admin/members/$memberNumber",
					params: { memberNumber: String(found.memberNumber) },
					search: { return: found.copyLabel },
				});
			} else {
				setNotOut(found);
			}
		},
	});

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				void form.handleSubmit();
			}}
			className="max-w-md space-y-3 border-t pt-6"
		>
			<form.Field
				name="label"
				validators={{
					onSubmit: ({ value }) =>
						value.trim() === ""
							? "Type the Copy label of a Copy that's come back."
							: undefined,
				}}
			>
				{(field) => (
					<>
						<Label htmlFor={field.name}>Book a Copy in</Label>
						<div className="flex gap-2">
							<Input
								id={field.name}
								name={field.name}
								autoComplete="off"
								aria-describedby={`${field.name}-hint`}
								value={field.state.value}
								onBlur={field.handleBlur}
								onChange={(event) => field.handleChange(event.target.value)}
								aria-invalid={field.state.meta.errors.length > 0}
								className="font-mono"
							/>
							<form.Subscribe selector={(state) => state.isSubmitting}>
								{(isSubmitting) => (
									<Button
										type="submit"
										variant="outline"
										disabled={isSubmitting}
									>
										Book in
									</Button>
								)}
							</form.Subscribe>
						</div>
						<p
							id={`${field.name}-hint`}
							className="text-sm text-muted-foreground"
						>
							Its Copy label: opens the page of the Member who has it, ready to
							book it in.
						</p>
						{field.state.meta.errors.map((error) => (
							<p key={error} className="text-sm text-destructive">
								{error}
							</p>
						))}
					</>
				)}
			</form.Field>
			{notOut ? (
				<output className="block text-sm">
					{notOut.found === "notOut" ? (
						<>
							<span className="font-mono font-semibold">
								{notOut.copyLabel}
							</span>{" "}
							isn't Out, so there's nothing to book in.
						</>
					) : notOut.found === "missingOrStolen" ? (
						// Keyed by the label, so each such Copy found starts afresh.
						<BackInStock key={notOut.copyLabel} copy={notOut} />
					) : (
						<>
							No Copy has label{" "}
							<span className="font-mono font-semibold">
								{notOut.copyLabel}
							</span>
							.
						</>
					)}
				</output>
			) : null}
		</form>
	);
}

/**
 * A Copy typed in to book in that isn't Out, as it's missing or stolen, offered back into stock
 * with the Copy state change, so a disc that's turned up can be rented again.
 */
function BackInStock({
	copy,
}: {
	copy: Extract<CopyOutFound, { found: "missingOrStolen" }>;
}) {
	const change = useStaffFn(changeCopyState);
	const [outcome, setOutcome] = useState<"inStock" | "noSuchCopy" | null>(null);
	const [saving, setSaving] = useState(false);
	const label = (
		<span className="font-mono font-semibold">{copy.copyLabel}</span>
	);

	if (outcome === "inStock") {
		return (
			<span>
				{label} is back in stock, so it can be rented.{" "}
				<Link
					to="/admin/copies/$copyLabel"
					params={{ copyLabel: copy.copyLabel }}
					className="underline underline-offset-4"
				>
					Open it
				</Link>
			</span>
		);
	}
	return (
		<span className="flex flex-wrap items-center gap-x-3 gap-y-1">
			<span>
				{label} isn't Out: it's {copy.copyState.toLowerCase()}. If it's turned
				up, put it back in stock to rent it again.
			</span>
			<Button
				type="button"
				variant="outline"
				size="sm"
				disabled={saving}
				onClick={async () => {
					setSaving(true);
					try {
						const changed = await change({
							data: { copyLabel: copy.copyLabel, copyState: "in_stock" },
						});
						if (changed) {
							setOutcome(changed.changed ? "inStock" : "noSuchCopy");
						}
					} finally {
						setSaving(false);
					}
				}}
			>
				Put back in stock
			</Button>
			{outcome === "noSuchCopy" ? (
				<span className="text-destructive">
					No Copy has this label any more.
				</span>
			) : null}
		</span>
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
