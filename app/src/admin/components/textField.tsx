import type { AnyFieldApi } from "@tanstack/react-form";
import type { ReactNode } from "react";
import type { z } from "zod";
import {
	Field,
	FieldDescription,
	FieldError,
	FieldLabel,
} from "#/admin/components/ui/field";
import { Input } from "#/admin/components/ui/input";
import { Textarea } from "#/admin/components/ui/textarea";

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
	aside,
}: {
	field: AnyFieldApi;
	label: string;
	hint?: string;
	/** Whether the form refuses to save it blank. */
	required?: boolean;
	/** How many lines the box shows, for an address or a review: one, as a text box, unless given. */
	lines?: number;
	type?: "text" | "tel" | "date";
	inputMode?: "numeric" | "decimal" | "email" | "url";
	className?: string;
	/** Beside the box, such as buttons that fill it in: give the box a width to leave them room. */
	aside?: ReactNode;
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
		<Field data-invalid={errors.length > 0} className="gap-2">
			<FieldLabel htmlFor={field.name}>{label}</FieldLabel>
			{/* In a div of its own, so the box keeps any width it's given rather than the field's. */}
			<div className={aside ? "flex flex-wrap items-center gap-2" : undefined}>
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
				{aside}
			</div>
			<FieldError
				id={`${field.name}-errors`}
				errors={errors.map((message) => ({ message }))}
			/>
			{hint ? (
				<FieldDescription id={`${field.name}-hint`}>{hint}</FieldDescription>
			) : null}
		</Field>
	);
}
