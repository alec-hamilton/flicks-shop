import { useForm } from "@tanstack/react-form";
import { Link, useNavigate } from "@tanstack/react-router";
import { OpenCopy } from "#/admin/components/openCopy";
import { Button } from "#/admin/components/ui/button";
import { Field, FieldError, FieldLabel } from "#/admin/components/ui/field";
import { Icon } from "#/admin/components/ui/icon";
import { Input } from "#/admin/components/ui/input";
import cameraIcon from "#/admin/icons/camera.png";

/**
 * The row at the top of the catalogue's pages: find a Title, open a Copy by its Copy label, or add
 * a Title. Finding goes to the Titles page with the search, which opens the Title if only one
 * matches.
 */
export function TitleFindRow({
	query = "",
	autoFocus,
}: {
	/** The search the Titles page shows the results of, if any. */
	query?: string;
	/** Which box the page puts the cursor in, if either. */
	autoFocus?: "title" | "copy";
}) {
	return (
		<div className="flex flex-wrap items-start gap-2">
			<FindTitle query={query} autoFocus={autoFocus === "title"} />
			<OpenCopy autoFocus={autoFocus === "copy"} />
			<Button asChild>
				<Link to="/titles/new">
					<Icon src={cameraIcon} />
					Add a Title
				</Link>
			</Button>
		</div>
	);
}

/** A Title number or words of a Title's name, typed to find the Title by. */
function FindTitle({
	query,
	autoFocus,
}: {
	query: string;
	autoFocus: boolean;
}) {
	const navigate = useNavigate();
	const form = useForm({
		defaultValues: { query },
		onSubmit: async ({ value }) => {
			await navigate({
				to: "/titles",
				search: { q: value.query.trim() },
			});
		},
	});

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				void form.handleSubmit();
			}}
			className="min-w-0 flex-[1_1_320px]"
		>
			<form.Field
				name="query"
				validators={{
					onSubmit: ({ value }) =>
						value.trim() === ""
							? "Type a Title number or words of its name to find a Title by."
							: undefined,
				}}
			>
				{(field) => {
					const errors = field.state.meta.errors;
					return (
						<Field className="gap-1">
							<FieldLabel htmlFor="find-title" className="sr-only">
								Find a Title
							</FieldLabel>
							<div className="flex gap-2">
								<Input
									id="find-title"
									name={field.name}
									autoComplete="off"
									autoFocus={autoFocus}
									placeholder="Find a Title by name or Title number"
									aria-describedby={
										errors.length > 0 ? "find-title-errors" : undefined
									}
									value={field.state.value}
									onBlur={field.handleBlur}
									onChange={(event) => field.handleChange(event.target.value)}
									aria-invalid={errors.length > 0}
								/>
								<form.Subscribe selector={(state) => state.isSubmitting}>
									{(isSubmitting) => (
										<Button
											type="submit"
											variant="outline"
											disabled={isSubmitting}
										>
											Find
										</Button>
									)}
								</form.Subscribe>
							</div>
							{errors.length > 0 ? (
								<FieldError id="find-title-errors">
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
