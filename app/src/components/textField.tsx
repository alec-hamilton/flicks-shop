import type { AnyFieldApi } from "@tanstack/react-form";
import type { z } from "zod";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { Textarea } from "#/components/ui/textarea";

/** What a check finds wrong with a field's value, as Staff read it, or nothing. */
export function problemWith(
	check: z.ZodType,
	value: unknown,
): string | undefined {
	return check.safeParse(value).error?.issues[0]?.message;
}

/** A labelled text box for one of a form's fields, with its errors right under it, then its hint. */
export function TextField({
	field,
	label,
	hint,
	required = false,
	lines,
	type = "text",
	inputMode,
	className,
}: {
	field: AnyFieldApi;
	label: string;
	hint?: string;
	/** Whether the form refuses to save it blank. */
	required?: boolean;
	/** How many lines the box shows, for an address or a review: one, as a text box, unless given. */
	lines?: number;
	type?: "text" | "tel" | "date";
	inputMode?: "numeric" | "decimal" | "email";
	className?: string;
}) {
	const errors: string[] = field.state.meta.errors;
	const describedBy = [
		errors.length > 0 ? `${field.name}-errors` : null,
		hint ? `${field.name}-hint` : null,
	]
		.filter(Boolean)
		.join(" ");
	const props = {
		id: field.name,
		name: field.name,
		// The counter's browser mustn't offer one Member's details for another's.
		autoComplete: "off",
		value: field.state.value,
		onBlur: field.handleBlur,
		"aria-invalid": errors.length > 0,
		"aria-required": required,
		"aria-describedby": describedBy || undefined,
		className,
	};
	return (
		<div className="space-y-2">
			<Label htmlFor={field.name}>{label}</Label>
			{lines ? (
				<Textarea
					{...props}
					rows={lines}
					onChange={(event) => field.handleChange(event.target.value)}
				/>
			) : (
				<Input
					{...props}
					type={type}
					inputMode={inputMode}
					onChange={(event) => field.handleChange(event.target.value)}
				/>
			)}
			{errors.length > 0 ? (
				<div id={`${field.name}-errors`}>
					{errors.map((error) => (
						<p key={error} className="text-sm text-destructive">
							{error}
						</p>
					))}
				</div>
			) : null}
			{hint ? (
				<p id={`${field.name}-hint`} className="text-sm text-muted-foreground">
					{hint}
				</p>
			) : null}
		</div>
	);
}
