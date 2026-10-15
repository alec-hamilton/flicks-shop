import { type AnyFieldApi, useForm } from "@tanstack/react-form";
import { type ReactNode, useState } from "react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { Textarea } from "#/components/ui/textarea";
import { parseMemberNumber } from "#/lib/memberNumber";
import type { MemberDetails } from "#/server/staff/memberDirectory.server";

/** A Member as the Member form saves them: their Member number and their details. */
export type MemberFormMember = MemberDetails & { memberNumber: number };

type MemberFormProps = {
	/** What the form starts with. */
	member: MemberFormMember;
	/** Whether Staff can change the Member number: only when adding a Member, since it never changes after. */
	memberNumberEditable: boolean;
	/** What the button that saves says. */
	saveLabel: string;
	/** A way out without saving. */
	cancel: ReactNode;
	/** Saves the Member as typed, giving back why it was refused, if it was, for the form to show. */
	onSave: (member: MemberFormMember) => Promise<string | undefined>;
};

/** The Member form: forenames, surname, address, mobile and email, and the Member number when adding. */
export function MemberForm({
	member,
	memberNumberEditable,
	saveLabel,
	cancel,
	onSave,
}: MemberFormProps) {
	const [refusal, setRefusal] = useState<string | null>(null);
	const form = useForm({
		defaultValues: { ...member, memberNumber: String(member.memberNumber) },
		onSubmit: async ({ value }) => {
			setRefusal(null);
			const memberNumber = memberNumberEditable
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
			{memberNumberEditable ? (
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
			<form.Field name="forenames">
				{(field) => <TextField field={field} label="Forenames" />}
			</form.Field>
			<form.Field
				name="surname"
				validators={{
					onSubmit: ({ value, fieldApi }) =>
						value.trim() === "" &&
						fieldApi.form.getFieldValue("forenames").trim() === ""
							? "Type the Member's forenames or surname."
							: undefined,
				}}
			>
				{(field) => <TextField field={field} label="Surname" />}
			</form.Field>
			<form.Field name="address">
				{(field) => <TextField field={field} label="Address" multiline />}
			</form.Field>
			<form.Field name="mobilePhone">
				{(field) => (
					<TextField field={field} label="Mobile" type="tel" className="w-60" />
				)}
			</form.Field>
			<form.Field name="email">
				{(field) => (
					// Not type="email": imported emails the browser rejects must still save.
					<TextField field={field} label="Email" inputMode="email" />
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

/** A labelled text box for one of the form's fields, with its hint and errors. */
function TextField({
	field,
	label,
	hint,
	multiline = false,
	type = "text",
	inputMode,
	className,
}: {
	field: AnyFieldApi;
	label: string;
	hint?: string;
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
