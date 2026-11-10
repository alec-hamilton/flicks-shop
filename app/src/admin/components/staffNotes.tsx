import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { problemWith } from "#/admin/components/textField";
import { Button } from "#/admin/components/ui/button";
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "#/admin/components/ui/card";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "#/admin/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "#/admin/components/ui/field";
import { Input } from "#/admin/components/ui/input";
import { useStaffFn } from "#/admin/components/useStaffFn";
import { formatTimeOnDay } from "#/admin/lib/format";
import { staffNoteText } from "#/admin/lib/staffNotes";
import {
	addStaffNote,
	deleteStaffNote,
	editStaffNote,
} from "#/admin/server/staff/staffNotes";
import type {
	StaffNote,
	StaffNoteRefusal,
} from "#/admin/server/staff/staffNotes.server";

/** Why editing or deleting a Staff note was refused, as Staff read it. */
const staffNoteRefused: Record<StaffNoteRefusal, string> = {
	noSuchStaffNote:
		"That Staff note had already been deleted, perhaps on another till.",
};

/**
 * The notes Staff leave each other on the counter, newest written first, each with when it was
 * written beside it, an Edit and a Delete, scrolling within the card past about five, and a box at
 * its foot to add one. Each change is saved at once, apart from any visit, and the counter reloads
 * with it.
 */
export function StaffNotes({
	notes,
	today,
}: {
	notes: StaffNote[];
	/** The shop's day, as YYYY-MM-DD, which the times are told by: 14:32 today, or yesterday. */
	today: string;
}) {
	return (
		<Card className="h-full">
			{/* As tall as Find a Member's header, with its Add a Member button, as every card's on the
			    counter is. */}
			<CardHeader className="min-h-8 border-b">
				<CardTitle className="text-lg leading-8">
					<h2>Staff notes</h2>
				</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-1 flex-col gap-4">
				{/* A white list sunk into the box, as Windows 95 shows one, scrolling within its own
				    frame past about five one-line notes, so a busy board doesn't stretch the counter. */}
				<div className="bg-canvas p-1 bevel-field">
					<div className="@container max-h-48 overflow-y-auto p-2 text-sm">
						{notes.length === 0 ? (
							<p className="text-muted-foreground">No Staff notes.</p>
						) : (
							<ul className="space-y-2">
								{notes.map((note) => (
									<StaffNoteRow key={note.id} note={note} today={today} />
								))}
							</ul>
						)}
					</div>
				</div>
				<AddStaffNote />
			</CardContent>
		</Card>
	);
}

/**
 * One Staff note: when it was written, then what it says, with its Edit and Delete. In a list too
 * narrow for all three side by side, as on a phone, what it says goes under the other two.
 */
function StaffNoteRow({ note, today }: { note: StaffNote; today: string }) {
	return (
		<li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 @xs:grid-cols-[auto_minmax(0,1fr)_auto]">
			<span className="col-start-1 row-start-1 whitespace-nowrap py-1 text-muted-foreground leading-5">
				{formatTimeOnDay(note.written, today)}
			</span>
			<p className="col-span-2 row-start-2 whitespace-pre-line wrap-break-word py-1 leading-5 @xs:col-span-1 @xs:col-start-2 @xs:row-start-1">
				{note.text}
				{note.edited ? (
					<span className="text-muted-foreground">
						{" "}
						· edited {formatTimeOnDay(note.edited, today)}
					</span>
				) : null}
			</p>
			<div className="col-start-2 row-start-1 flex gap-1 @xs:col-start-3">
				<EditStaffNote note={note} />
				<DeleteStaffNote note={note} />
			</div>
		</li>
	);
}

/** The one-line box at the foot of the card that adds a Staff note, on Enter or Add. */
function AddStaffNote() {
	const router = useRouter();
	const add = useStaffFn(addStaffNote, "Couldn't add the Staff note");
	const [text, setText] = useState("");
	const [problem, setProblem] = useState<string | null>(null);
	const [adding, setAdding] = useState(false);
	return (
		<form
			className="mt-auto"
			onSubmit={async (event) => {
				event.preventDefault();
				const found = problemWith(staffNoteText, text);
				if (found) {
					setProblem(found);
					return;
				}
				setAdding(true);
				try {
					if (await add({ data: { text } })) {
						setText("");
						await router.invalidate();
					}
				} finally {
					setAdding(false);
				}
			}}
		>
			<Field className="gap-2">
				<FieldLabel htmlFor="new-staff-note" className="sr-only">
					New Staff note
				</FieldLabel>
				<div className="flex gap-2">
					<Input
						id="new-staff-note"
						autoComplete="off"
						placeholder="A note, signed with your initials"
						value={text}
						aria-invalid={problem !== null}
						aria-describedby={problem ? "new-staff-note-problem" : undefined}
						onChange={(event) => {
							setText(event.target.value);
							setProblem(null);
						}}
					/>
					<Button type="submit" disabled={adding}>
						Add
					</Button>
				</div>
				<FieldError id="new-staff-note-problem">{problem}</FieldError>
			</Field>
		</form>
	);
}

/** Editing a Staff note's text, in a dialog. It keeps its place and when it was written. */
function EditStaffNote({ note }: { note: StaffNote }) {
	const router = useRouter();
	const edit = useStaffFn(editStaffNote, "Couldn't edit the Staff note");
	const [open, setOpen] = useState(false);
	const [text, setText] = useState(note.text);
	const [problem, setProblem] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);
	const field = `staff-note-${note.id}-text`;
	return (
		<Dialog
			open={open}
			onOpenChange={(opening) => {
				setOpen(opening);
				setText(note.text);
				setProblem(null);
			}}
		>
			<DialogTrigger asChild>
				<Button type="button" variant="outline" size="xs">
					Edit
				</Button>
			</DialogTrigger>
			<DialogContent>
				<form
					onSubmit={async (event) => {
						event.preventDefault();
						const found = problemWith(staffNoteText, text);
						if (found) {
							setProblem(found);
							return;
						}
						setSaving(true);
						try {
							const outcome = await edit({ data: { id: note.id, text } });
							if (outcome) {
								setOpen(false);
								if (outcome.edited) {
									toast.success("Staff note saved");
								} else {
									toast.error(staffNoteRefused[outcome.reason]);
								}
								await router.invalidate();
							}
						} finally {
							setSaving(false);
						}
					}}
					className="space-y-4"
				>
					<DialogHeader>
						<DialogTitle>Edit Staff note</DialogTitle>
						<DialogDescription>
							It keeps its place, and when it was written.
						</DialogDescription>
					</DialogHeader>
					<Field className="gap-2">
						<FieldLabel htmlFor={field}>Note</FieldLabel>
						<Input
							id={field}
							autoComplete="off"
							autoFocus
							value={text}
							aria-invalid={problem !== null}
							aria-describedby={problem ? `${field}-problem` : undefined}
							onChange={(event) => {
								setText(event.target.value);
								setProblem(null);
							}}
						/>
						<FieldError id={`${field}-problem`}>{problem}</FieldError>
					</Field>
					<DialogFooter>
						<DialogClose asChild>
							<Button type="button" variant="outline">
								Cancel
							</Button>
						</DialogClose>
						<Button type="submit" disabled={saving}>
							Save
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

/** Deleting a Staff note, once Staff confirm it in a dialog. It's then gone (ADR-0012). */
function DeleteStaffNote({ note }: { note: StaffNote }) {
	const router = useRouter();
	const remove = useStaffFn(deleteStaffNote, "Couldn't delete the Staff note");
	const [open, setOpen] = useState(false);
	const [deleting, setDeleting] = useState(false);
	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<Button type="button" variant="outline" size="xs">
					Delete
				</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader destructive>
					<DialogTitle>Delete this Staff note?</DialogTitle>
					<DialogDescription>
						“{note.text}” It can't be brought back.
					</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<DialogClose asChild>
						<Button type="button" variant="outline">
							Cancel
						</Button>
					</DialogClose>
					<Button
						type="button"
						variant="destructive"
						disabled={deleting}
						onClick={async () => {
							setDeleting(true);
							try {
								const outcome = await remove({ data: { id: note.id } });
								if (outcome) {
									setOpen(false);
									if (outcome.deleted) {
										toast.success("Staff note deleted");
									} else {
										toast.error(staffNoteRefused[outcome.reason]);
									}
									await router.invalidate();
								}
							} finally {
								setDeleting(false);
							}
						}}
					>
						Delete Staff note
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
