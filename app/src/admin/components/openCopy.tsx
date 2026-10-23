import { useForm } from "@tanstack/react-form";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "#/admin/components/ui/button";
import { Field, FieldError, FieldLabel } from "#/admin/components/ui/field";
import { Input } from "#/admin/components/ui/input";
import { copyLabelTyped } from "#/admin/lib/copyLabel";

/**
 * A Copy label typed to open its Copy's page, to check it or change its Copy state, found as at
 * the counter: a box and a button, as the find row has them. A label no Copy has opens a page that
 * says so, with this box again.
 */
export function OpenCopy({ autoFocus = false }: { autoFocus?: boolean }) {
	const navigate = useNavigate();
	const form = useForm({
		defaultValues: { label: "" },
		onSubmit: async ({ value }) => {
			await navigate({
				to: "/copies/$copyLabel",
				params: { copyLabel: copyLabelTyped(value.label) },
			});
		},
	});

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				void form.handleSubmit();
			}}
		>
			<form.Field
				name="label"
				validators={{
					onSubmit: ({ value }) =>
						value.trim() === ""
							? "Type the Copy label of the Copy to open."
							: undefined,
				}}
			>
				{(field) => {
					const errors = field.state.meta.errors;
					return (
						<Field className="gap-1">
							<FieldLabel htmlFor="open-copy-label" className="sr-only">
								Open a Copy by its Copy label
							</FieldLabel>
							<div className="flex gap-2">
								<Input
									id="open-copy-label"
									name={field.name}
									autoComplete="off"
									autoFocus={autoFocus}
									placeholder="Copy label"
									aria-describedby={
										errors.length > 0 ? "open-copy-label-errors" : undefined
									}
									value={field.state.value}
									onBlur={field.handleBlur}
									onChange={(event) => field.handleChange(event.target.value)}
									aria-invalid={errors.length > 0}
									className="w-40"
								/>
								<form.Subscribe selector={(state) => state.isSubmitting}>
									{(isSubmitting) => (
										<Button
											type="submit"
											variant="outline"
											disabled={isSubmitting}
										>
											Open Copy
										</Button>
									)}
								</form.Subscribe>
							</div>
							{errors.length > 0 ? (
								<FieldError id="open-copy-label-errors">
									{errors.map((error) => (
										<p key={error}>{error}</p>
									))}
								</FieldError>
							) : null}
						</Field>
					);
				}}
			</form.Field>
		</form>
	);
}
