import { useForm } from "@tanstack/react-form";
import { Alert, AlertDescription } from "#/components/ui/alert";
import { Button } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "#/components/ui/field";
import { Input } from "#/components/ui/input";

/** The label box: one Copy label or several, typed or scanned, for the visit to look up. */
export function RentOut({
	problem,
	onAdd,
}: {
	/** Why putting a Copy back in stock was refused, if it just was. */
	problem: string | null;
	onAdd: (labels: string) => void;
}) {
	const form = useForm({
		defaultValues: { copyLabels: "" },
		onSubmit: ({ value, formApi }) => {
			if (value.copyLabels.trim() !== "") {
				onAdd(value.copyLabels);
				// Straight away, so the next labels can be typed or scanned while these are looked up.
				formApi.reset();
			}
		},
	});

	return (
		<Card>
			<CardContent>
				<form
					onSubmit={(event) => {
						event.preventDefault();
						void form.handleSubmit();
					}}
					className="space-y-3"
				>
					<form.Field name="copyLabels">
						{(field) => (
							<Field>
								<FieldLabel htmlFor={field.name} className="text-base">
									Rent out: type or scan Copy labels
								</FieldLabel>
								<div className="flex gap-2">
									<Input
										id={field.name}
										name={field.name}
										autoComplete="off"
										autoFocus
										placeholder="25012-XA 1532-B …"
										aria-describedby={`${field.name}-hint`}
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={(event) => field.handleChange(event.target.value)}
										className="h-14 text-xl md:text-xl"
									/>
									<Button type="submit" className="h-14 px-6">
										Add
									</Button>
								</div>
								<FieldDescription id={`${field.name}-hint`}>
									Several at once, separated by spaces. Case and the hyphen
									don't matter: 1532b finds 1532-B.
								</FieldDescription>
							</Field>
						)}
					</form.Field>
					{problem ? (
						<Alert variant="destructive">
							<AlertDescription>{problem}</AlertDescription>
						</Alert>
					) : null}
				</form>
			</CardContent>
		</Card>
	);
}
