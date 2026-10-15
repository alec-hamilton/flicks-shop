import { type AnyFieldApi, useForm } from "@tanstack/react-form";
import { type ReactNode, useState } from "react";
import type { z } from "zod";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { Textarea } from "#/components/ui/textarea";
import {
	named,
	needsName,
	newMemberAddress,
	newMemberEmail,
	newMemberForenames,
	newMemberSurname,
} from "#/lib/memberDetails";
import { parseMemberNumber } from "#/lib/memberNumber";
import type { MemberDetails } from "#/server/staff/memberDirectory.server";

/** A Member as the Member form saves them: their Member number and their details. */
export type MemberFormMember = MemberDetails & { memberNumber: number };

type MemberFormProps = {
	/** What the form starts with. */
	member: MemberFormMember;
	/**
	 * Whether the form adds a Member. Then Staff can change the Member number, which never changes
	 * after, and the Member needs forenames, a surname, an address and an email
	 * (`#/lib/memberDetails`).
	 */
	adding: boolean;
	/** What the button that saves says. */
	saveLabel: string;
	/** A way out without saving. */
	cancel: ReactNode;
	/** Saves the Member as typed, giving back why it was refused, if it was, for the form to show. */
	onSave: (member: MemberFormMember) => Promise<string | undefined>;
};

/**
 * The Member form: the Member number when adding, then forenames, surname, address and email, and
 * last the optional mobile, so what Staff must fill in comes first.
 */
export function MemberForm({
	member,
	adding,
	saveLabel,
	cancel,
	onSave,
}: MemberFormProps) {
	const [refusal, setRefusal] = useState<string | null>(null);
	const form = useForm({
		defaultValues: { ...member, memberNumber: String(member.memberNumber) },
		onSubmit: async ({ value }) => {
			setRefusal(null);
			const memberNumber = adding
				? parseMemberNumber(value.memberNumber)
				: member.memberNumber;
			if (memberNumber !== null) {
				setRefusal((await onSave({ ...value, memberNumber })) ?? null);
			}
		},
	});

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				void form.handleSubmit();
			}}
			className="max-w-md space-y-4"
		>
			{adding ? (
				<form.Field
					name="memberNumber"
					validators={{
						onSubmit: ({ value }) => {
							const memberNumber = parseMemberNumber(value);
							return memberNumber === null || memberNumber < 1
								? "A Member number is a whole number from 1 up."
								: undefined;
						},
					}}
				>
					{(field) => (
						<TextField
							field={field}
							label="Member number"
							hint="Suggested: the number after the last Member's. Write it on their card."
							inputMode="numeric"
							className="w-40 font-mono"
						/>
					)}
				</form.Field>
			) : null}
			<form.Field
				name="forenames"
				validators={
					adding
						? {
								onSubmit: ({ value }) => problemWith(newMemberForenames, value),
							}
						: undefined
				}
			>
				{(field) => (
					<TextField field={field} label="Forenames" required={adding} />
				)}
			</form.Field>
			<form.Field
				name="surname"
				validators={{
					onSubmit: ({ value, fieldApi }) => {
						if (adding) {
							return problemWith(newMemberSurname, value);
						}
						const forenames = fieldApi.form.getFieldValue("forenames");
						return named({ forenames, surname: value }) ? undefined : needsName;
					},
				}}
			>
				{(field) => (
					<TextField field={field} label="Surname" required={adding} />
				)}
			</form.Field>
			<form.Field
				name="address"
				validators={
					adding
						? { onSubmit: ({ value }) => problemWith(newMemberAddress, value) }
						: undefined
				}
			>
				{(field) => (
					<TextField
						field={field}
						label="Address"
						multiline
						required={adding}
					/>
				)}
			</form.Field>
			<form.Field
				name="email"
				validators={
					adding
						? {
								// Once typed, so a slip shows before Staff move on.
								onBlur: ({ value }) =>
									value.trim() === ""
										? undefined
										: problemWith(newMemberEmail, value),
								onSubmit: ({ value }) => problemWith(newMemberEmail, value),
							}
						: undefined
				}
			>
				{(field) => (
					// Not type="email", whose own check would refuse some imported emails when
					// editing. Adding checks the email itself.
					<TextField
						field={field}
						label="Email"
						inputMode="email"
						required={adding}
					/>
				)}
			</form.Field>
			<form.Field name="mobilePhone">
				{(field) => (
					<TextField
						field={field}
						label={adding ? "Mobile (optional)" : "Mobile"}
						type="tel"
						className="w-60"
					/>
				)}
			</form.Field>
			{refusal ? (
				<p role="alert" className="text-sm text-destructive">
					{refusal}
				</p>
			) : null}
			<div className="flex items-center gap-4">
				<form.Subscribe selector={(state) => state.isSubmitting}>
					{(isSubmitting) => (
						<Button type="submit" disabled={isSubmitting}>
							{saveLabel}
						</Button>
					)}
				</form.Subscribe>
				{cancel}
			</div>
		</form>
	);
}

/** What a check finds wrong with a field's value, as Staff read it, or nothing. */
function problemWith(check: z.ZodType, value: string): string | undefined {
	return check.safeParse(value).error?.issues[0]?.message;
}

/** A labelled text box for one of the form's fields, with its hint and errors. */
function TextField({
	field,
	label,
	hint,
	required = false,
	multiline = false,
	type = "text",
	inputMode,
	className,
}: {
	field: AnyFieldApi;
	label: string;
	hint?: string;
	/** Whether the form refuses to save it blank. */
	required?: boolean;
	/** A box of several lines, for an address. */
	multiline?: boolean;
	type?: "text" | "tel";
	inputMode?: "numeric" | "email";
	className?: string;
}) {
	const errors: string[] = field.state.meta.errors;
	const describedBy = [
		hint ? `${field.name}-hint` : null,
		errors.length > 0 ? `${field.name}-errors` : null,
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
			{multiline ? (
				<Textarea
					{...props}
					rows={4}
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
			{hint ? (
				<p id={`${field.name}-hint`} className="text-sm text-muted-foreground">
					{hint}
				</p>
			) : null}
			{errors.length > 0 ? (
				<div id={`${field.name}-errors`}>
					{errors.map((error) => (
						<p key={error} className="text-sm text-destructive">
							{error}
						</p>
					))}
				</div>
			) : null}
		</div>
	);
}
