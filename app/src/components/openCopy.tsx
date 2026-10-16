import { useForm } from "@tanstack/react-form";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { copyLabelTyped } from "#/lib/copyLabel";

/**
 * A Copy label typed to open its Copy's page, to check it or change its Copy state, found as at
 * the counter. A label no Copy has opens a page that says so, with this box again.
 */
export function OpenCopy({ autoFocus = false }: { autoFocus?: boolean }) {
	const navigate = useNavigate();
	const form = useForm({
		defaultValues: { label: "" },
		onSubmit: async ({ value }) => {
			await navigate({
				to: "/admin/copies/$copyLabel",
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
			className="max-w-md space-y-3"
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
				{(field) => (
					<>
						<Label htmlFor={field.name}>Open a Copy</Label>
						<div className="flex gap-2">
							<Input
								id={field.name}
								name={field.name}
								autoComplete="off"
								autoFocus={autoFocus}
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
										Open
									</Button>
								)}
							</form.Subscribe>
						</div>
						<p
							id={`${field.name}-hint`}
							className="text-sm text-muted-foreground"
						>
							Its Copy label, to check it or change its Copy state.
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
	);
}
