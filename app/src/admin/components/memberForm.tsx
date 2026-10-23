import { useForm } from "@tanstack/react-form";
import { type ReactNode, useState } from "react";
import { problemWith, TextField } from "#/admin/components/textField";
import { Button } from "#/admin/components/ui/button";
import {
	memberEmail,
	memberNumberProblem,
	mobilePhone,
	named,
	needsName,
	newMemberAddress,
	newMemberEmail,
	newMemberForenames,
	newMemberNumber,
	newMemberSurname,
} from "#/admin/lib/memberDetails";
import { parseMemberNumber } from "#/admin/lib/memberNumber";
import type { EditedMemberDetails } from "#/admin/server/staff/memberDirectory.server";

/**
 * A Member as the Member form saves them: their Member number and their details, home and work
 * phones included, which are blank when adding.
 */
export type MemberFormMember = EditedMemberDetails & { memberNumber: number };

type MemberFormProps = {
	/** What the form starts with: when adding, the suggested Member number. */
	member: MemberFormMember;
	/**
	 * Whether the form adds a Member. Then Staff can change the Member number, which never changes
	 * after, and the Member needs forenames, a surname, an address and an email. Editing, they need
	 * only forenames or a surname. Either way an email or mobile typed must look like one
	 * (`#/admin/lib/memberDetails`).
	 */
	adding: boolean;
	/** What the button that saves says. */
	saveLabel: string;
	/** A way out without saving. */
	cancel: ReactNode;
	/** What the form says just above its buttons, if anything. */
	footnote?: ReactNode;
	/**
	 * Saves the Member as typed, giving back why it was refused, if it was, for the form to show.
	 * When adding, the form shows it under the Member number, as adding refuses only a Member
	 * number another Member has.
	 */
	onSave: (member: MemberFormMember) => Promise<string | undefined>;
};

/** Two fields side by side, one above the other when there isn't room. */
const sideBySide =
	"grid grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))] gap-4";

/**
 * The Member form: the Member number, then forenames and surname, address, mobile and email, and
 * any home and work phones the Member has. When adding, Staff give the Member number, suggested;
 * when editing, it's shown, as it never changes.
 */
export function MemberForm({
	member,
	adding,
	saveLabel,
	cancel,
	footnote,
	onSave,
}: MemberFormProps) {
	const [refusal, setRefusal] = useState<string | null>(null);
	const form = useForm({
		defaultValues: { ...member, memberNumber: String(member.memberNumber) },
		onSubmit: async ({ value, formApi }) => {
			setRefusal(null);
			const memberNumber = adding
				? parseMemberNumber(value.memberNumber)
				: member.memberNumber;
			if (memberNumber === null) {
				return;
			}
			const refused = await onSave({ ...value, memberNumber });
			if (refused === undefined) {
				return;
			}
			if (adding) {
				// The field's own error, so it goes once Staff change the number, and the field
				// ready to type another into.
				formApi.setFieldMeta("memberNumber", (meta) => ({
					...meta,
					errorMap: { ...meta.errorMap, onSubmit: refused },
				}));
				const input = document.getElementById("memberNumber");
				if (input instanceof HTMLInputElement) {
					input.focus();
					input.select();
				}
			} else {
				setRefusal(refused);
			}
		},
	});

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				void form.handleSubmit();
			}}
			className="max-w-[680px] space-y-5"
		>
			{adding ? (
				<form.Field
					name="memberNumber"
					validators={{
						onSubmit: ({ value }) => {
							const memberNumber = parseMemberNumber(value);
							return memberNumber === null
								? memberNumberProblem
								: problemWith(newMemberNumber, memberNumber);
						},
					}}
				>
					{(field) => (
						<TextField
							field={field}
							label="Member number"
							hint={
								parseMemberNumber(field.state.value) === member.memberNumber
									? `${member.memberNumber} is next after the most recently joined Member. Write it on their card.`
									: "Suggested: the number after the last Member's. Write it on their card."
							}
							inputMode="numeric"
							className="h-11 w-44 text-xl md:text-xl"
						/>
					)}
				</form.Field>
			) : (
				<div className="space-y-1">
					<p className="text-sm text-muted-foreground">Member number</p>
					<p className="text-xl">{member.memberNumber}</p>
					<p className="text-sm text-muted-foreground">
						Fixed once they've joined, so their card always finds them.
					</p>
				</div>
			)}
			<div className={sideBySide}>
				<form.Field
					name="forenames"
					validators={
						adding
							? {
									onSubmit: ({ value }) =>
										problemWith(newMemberForenames, value),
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
							return named({ forenames, surname: value })
								? undefined
								: needsName;
						},
					}}
				>
					{(field) => (
						<TextField field={field} label="Surname" required={adding} />
					)}
				</form.Field>
			</div>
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
						lines={3}
						required={adding}
						// Three lines tall, padding and border included, as the box grows with
						// what's typed rather than taking its rows.
						className="min-h-19.5"
					/>
				)}
			</form.Field>
			<div className={sideBySide}>
				<form.Field
					name="mobilePhone"
					validators={{
						// Once typed, so a slip shows before Staff move on.
						onBlur: ({ value }) => problemWith(mobilePhone, value),
						onSubmit: ({ value }) => problemWith(mobilePhone, value),
					}}
				>
					{(field) => (
						<TextField
							field={field}
							label={adding ? "Mobile (optional)" : "Mobile"}
							type="tel"
						/>
					)}
				</form.Field>
				<form.Field
					name="email"
					validators={{
						// Once typed, so a slip shows before Staff move on.
						onBlur: ({ value }) => problemWith(memberEmail, value),
						onSubmit: ({ value }) =>
							problemWith(adding ? newMemberEmail : memberEmail, value),
					}}
				>
					{(field) => (
						// Not type="email", whose own check would speak before the form's.
						<TextField
							field={field}
							label="Email"
							inputMode="email"
							required={adding}
						/>
					)}
				</form.Field>
				{/* Only those the Member had when the form opened, so a box stays while Staff clear
				    it. Staff correct or clear these but never add one, as nobody gives one any
				    more. */}
				{member.homePhone ? (
					<form.Field name="homePhone">
						{(field) => (
							<TextField field={field} label="Home phone" type="tel" />
						)}
					</form.Field>
				) : null}
				{member.workPhone ? (
					<form.Field name="workPhone">
						{(field) => (
							<TextField field={field} label="Work phone" type="tel" />
						)}
					</form.Field>
				) : null}
			</div>
			<div className="space-y-4">
				{footnote ? (
					<div className="text-sm text-muted-foreground">{footnote}</div>
				) : null}
				{refusal ? (
					<p role="alert" className="text-sm text-destructive">
						{refusal}
					</p>
				) : null}
				<div className="flex flex-wrap gap-2 border-t pt-4">
					<form.Subscribe selector={(state) => state.isSubmitting}>
						{(isSubmitting) => (
							<Button type="submit" disabled={isSubmitting}>
								{saveLabel}
							</Button>
						)}
					</form.Subscribe>
					{cancel}
				</div>
			</div>
		</form>
	);
}
