import { useForm } from "@tanstack/react-form";
import { Alert, AlertDescription } from "#/admin/components/ui/alert";
import { Button } from "#/admin/components/ui/button";
import { Card, CardContent } from "#/admin/components/ui/card";
import {
	Field,
	FieldDescription,
	FieldLabel,
} from "#/admin/components/ui/field";
import { Input } from "#/admin/components/ui/input";
import { TitleSearch } from "./titleSearch";

/**
 * The label box, for one Copy label or several, and under it the search by Title, to pick a Copy
 * by its label from its Title's: either adds the Copies for the visit to look up.
 */
export function RentOut({
	problem,
	isGoingOut,
	onAdd,
}: {
	/** Why putting a Copy back in stock was refused, if it just was. */
	problem: string | null;
	/** Whether a Copy is going out on the visit already, so the search can't pick it again. */
	isGoingOut: (copyLabel: string) => boolean;
	onAdd: (labels: string) => void;
}) {
	const form = useForm({
		defaultValues: { copyLabels: "" },
		onSubmit: ({ value, formApi }) => {
			if (value.copyLabels.trim() !== "") {
				onAdd(value.copyLabels);
				// Straight away, so the next labels can be typed while these are looked up.
				formApi.reset();
			}
		},
	});

	return (
		<Card>
			<CardContent className="space-y-5">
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
									Rent out: type Copy labels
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
				<TitleSearch isGoingOut={isGoingOut} onPick={onAdd} />
			</CardContent>
		</Card>
	);
}
