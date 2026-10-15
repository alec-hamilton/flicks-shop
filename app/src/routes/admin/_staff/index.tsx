import { useForm } from "@tanstack/react-form";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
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
	const [notFound, setNotFound] = useState<string | null>(null);
	const form = useForm({
		defaultValues: { query: "" },
		onSubmit: async ({ value }) => {
			setNotFound(null);
			try {
				const search = await find({ data: { query: value.query } });
				if (search.found === "one") {
					await navigate({
						to: "/admin/members/$memberNumber",
						params: { memberNumber: String(search.memberNumber) },
					});
				} else {
					setNotFound(value.query.trim());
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
		<form
			onSubmit={(event) => {
				event.preventDefault();
				void form.handleSubmit();
			}}
			className="max-w-sm space-y-3"
		>
			<form.Field
				name="query"
				validators={{
					onSubmit: ({ value }) =>
						value.trim() === "" ? "Type a Member number." : undefined,
				}}
			>
				{(field) => (
					<>
						<Label htmlFor={field.name}>Member number</Label>
						<div className="flex gap-2">
							<Input
								id={field.name}
								name={field.name}
								inputMode="numeric"
								autoComplete="off"
								autoFocus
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
						{field.state.meta.errors.map((error) => (
							<p key={error} className="text-sm text-destructive">
								{error}
							</p>
						))}
					</>
				)}
			</form.Field>
			{notFound !== null ? (
				<output className="block text-sm">
					No Member has number {notFound}.
				</output>
			) : null}
		</form>
	);
}
