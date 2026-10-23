import { useEffect, useRef, useState } from "react";
import { writtenOn } from "#/admin/components/notes";
import { Badge } from "#/admin/components/ui/badge";
import { Button } from "#/admin/components/ui/button";
import {
	Card,
	CardAction,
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
} from "#/admin/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "#/admin/components/ui/field";
import { Textarea } from "#/admin/components/ui/textarea";
import { formatDay } from "#/admin/lib/format";
import { cn } from "#/admin/lib/utils";
import { type NoteChange, notesListed } from "#/admin/lib/visit";
import { noteHasText } from "#/admin/lib/visitRules";
import type { NoteChangeRefusal } from "#/admin/server/staff/counter.server";
import type { MemberNote } from "#/admin/server/staff/notes.server";
import type { VisitHere } from "../useVisit";

/** What the Notes panel reads of the visit, and what it does to the Member's notes. */
type NotesVisit = Pick<
	VisitHere,
	| "today"
	| "memberNote"
	| "changeMemberNote"
	| "noteChanges"
	| "editNote"
	| "deleteNote"
	| "undoNoteChange"
>;

/**
 * Every note about the Member, newest written first, beside the visit, with an Add note, and each
 * with an Edit and a Delete, all of which the visit records when it's confirmed. Adding and
 * editing open one dialog to write in. The new note is listed first, a note being deleted is
 * struck through and one being edited shows its new text, each with an Undo, and a change
 * confirming refused says why.
 */
export function Notes({
	notes,
	visit,
	confirming,
}: {
	/** The Member's notes, as their page has them. */
	notes: MemberNote[];
	visit: NotesVisit;
	/** Whether a confirm is under way, which sends the changes as they are. */
	confirming: boolean;
}) {
	const changes = new Map(
		visit.noteChanges.map((change) => [change.note.id, change]),
	);
	const listed = notesListed(notes, visit);
	const adding = noteHasText(visit.memberNote);
	// One dialog, for writing the new note or editing one of the Member's. What it's for stays set
	// as it closes, so it fades out as it was.
	const [open, setOpen] = useState(false);
	const [writing, setWriting] = useState<MemberNote | "new">("new");
	const write = (note: MemberNote | "new") => {
		setWriting(note);
		setOpen(true);
	};

	return (
		<Card>
			<Dialog open={open} onOpenChange={setOpen}>
				<CardHeader className="border-b">
					<CardTitle className="text-lg leading-8">
						<h2>Notes ({notes.length})</h2>
					</CardTitle>
					<CardAction>
						{/* One new note a visit: the one being added is changed with its Edit. */}
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={confirming || adding}
							onClick={() => write("new")}
						>
							Add note…
						</Button>
					</CardAction>
				</CardHeader>
				<CardContent>
					{/*
					 * A white list sunk into the box, as Windows 95 shows one, scrolling within its own frame,
					 * so a Member with years of notes doesn't push This visit off screen.
					 */}
					<div className="bg-canvas p-1 bevel-field">
						<div className="max-h-96 space-y-3 overflow-y-auto p-2 text-sm">
							{adding ? (
								<div className="space-y-1">
									<p className="whitespace-pre-line wrap-break-word">
										{visit.memberNote}
									</p>
									<p className="text-muted-foreground">
										{formatDay(visit.today)}
									</p>
									<div className="flex flex-wrap items-center gap-2">
										<Badge variant="info">Adding</Badge>
										<Button
											type="button"
											variant="outline"
											size="xs"
											disabled={confirming}
											onClick={() => write("new")}
										>
											Edit
										</Button>
										<Button
											type="button"
											variant="ghost"
											size="xs"
											disabled={confirming}
											onClick={() => visit.changeMemberNote("")}
										>
											Undo
										</Button>
									</div>
								</div>
							) : null}
							{listed.length === 0 && !adding ? (
								<p className="text-muted-foreground">No notes.</p>
							) : (
								listed.map((note) => (
									<NoteRow
										key={note.id}
										note={note}
										change={changes.get(note.id)}
										visit={visit}
										confirming={confirming}
										onEdit={() => write(note)}
									/>
								))
							)}
						</div>
					</div>
				</CardContent>
				<DialogContent>
					{writing === "new" ? (
						<NoteForm
							key="new"
							note={null}
							text={visit.memberNote}
							onSave={(text) => {
								visit.changeMemberNote(text);
								setOpen(false);
							}}
						/>
					) : (
						<NoteForm
							key={writing.id}
							note={writing}
							text={changes.get(writing.id)?.newText ?? writing.text}
							onSave={(text) => {
								visit.editNote(writing, text);
								setOpen(false);
							}}
						/>
					)}
				</DialogContent>
			</Dialog>
		</Card>
	);
}

/**
 * The note dialog's form, for the new note about the Member or one of their notes: its text, with
 * the caret at the end, where Staff add to a note. It starts with the text the note has in the
 * visit, and saves it only once it has more than spaces, so a note is only ever deleted with its
 * Delete.
 */
function NoteForm({
	note,
	text,
	onSave,
}: {
	/** The note it edits, or null for the new note. */
	note: MemberNote | null;
	/** The text it starts with: the note's in the visit, or nothing for a new note not yet added. */
	text: string;
	onSave: (text: string) => void;
}) {
	// The dialog's content goes when it closes, so each opening starts afresh, and says what it's
	// for as it opened, not as what it saved changes it while it fades out.
	const [typed, setTyped] = useState(text);
	const [adding] = useState(note === null && !noteHasText(text));
	const [tried, setTried] = useState(false);
	const ref = useRef<HTMLTextAreaElement>(null);
	useEffect(() => {
		const textarea = ref.current;
		textarea?.focus();
		textarea?.setSelectionRange(textarea.value.length, textarea.value.length);
	}, []);
	const blank = !noteHasText(typed);

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				if (blank) {
					setTried(true);
				} else {
					onSave(typed);
				}
			}}
			className="space-y-4"
		>
			<DialogHeader>
				<DialogTitle>
					{note
						? `Edit the note of ${writtenOn(note)}`
						: adding
							? "Add a note"
							: "Change the new note"}
				</DialogTitle>
				<DialogDescription>
					{note
						? "To add to it, end with “Edit:” and your initials."
						: "About this Member, such as a preference or a warning, with your initials."}
				</DialogDescription>
			</DialogHeader>
			<Field className="gap-2">
				<FieldLabel htmlFor="note-text">Note</FieldLabel>
				<Textarea
					id="note-text"
					ref={ref}
					rows={4}
					value={typed}
					aria-invalid={tried && blank}
					onChange={(event) => setTyped(event.target.value)}
				/>
				{tried && blank ? (
					<FieldError>
						{note
							? "A note can't be blank. Delete it instead."
							: "Type the note, with your initials."}
					</FieldError>
				) : null}
			</Field>
			<DialogFooter>
				<DialogClose asChild>
					<Button type="button" variant="outline">
						Cancel
					</Button>
				</DialogClose>
				<Button type="submit">{adding ? "Add note" : "Change note"}</Button>
			</DialogFooter>
		</form>
	);
}

/** A note, with its change in the visit if it has one, and what Staff can do to it. */
function NoteRow({
	note,
	change,
	visit,
	confirming,
	onEdit,
}: {
	note: MemberNote;
	change: NoteChange | undefined;
	visit: NotesVisit;
	confirming: boolean;
	/** Opens the note dialog to edit it. */
	onEdit: () => void;
}) {
	const deleting = change?.newText === null;
	const undo = (
		<Button
			type="button"
			variant="ghost"
			size="xs"
			disabled={confirming}
			onClick={() => visit.undoNoteChange(note.id)}
		>
			Undo
		</Button>
	);

	if (change?.refusal) {
		// Shown as the page has it now: Staff undo the change, then make it again if they still want it.
		return (
			<div className="space-y-1 bg-destructive/10 p-2">
				<p className="whitespace-pre-line wrap-break-word">{note.text}</p>
				<NoteDays note={note} />
				<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
					<p className="text-destructive">
						{noteChangeRefusalText(change.refusal)}
					</p>
					{undo}
				</div>
			</div>
		);
	}

	return (
		<div className="space-y-1">
			<p
				className={cn(
					"whitespace-pre-line wrap-break-word",
					deleting && "text-muted-foreground line-through",
				)}
			>
				{change?.newText ?? note.text}
			</p>
			<NoteDays note={note} />
			<div className="flex flex-wrap items-center gap-2">
				{change ? (
					<Badge variant={deleting ? "destructive" : "info"}>
						{deleting ? "Deleting" : "Changing"}
					</Badge>
				) : null}
				{deleting ? null : (
					<>
						<Button
							type="button"
							variant="outline"
							size="xs"
							disabled={confirming}
							onClick={onEdit}
						>
							Edit
						</Button>
						<Button
							type="button"
							variant="outline"
							size="xs"
							disabled={confirming}
							onClick={() => visit.deleteNote(note)}
						>
							Delete
						</Button>
					</>
				)}
				{change ? undo : null}
			</div>
		</div>
	);
}

/** The day a note was written, and the day it was last edited, if it was. */
function NoteDays({ note }: { note: MemberNote }) {
	return (
		<p className="text-muted-foreground">
			{writtenOn(note)}
			{note.editedDate ? ` · edited ${formatDay(note.editedDate)}` : null}
		</p>
	);
}

/** Why confirming refused a change to a note, as Staff read it. */
function noteChangeRefusalText(refusal: NoteChangeRefusal): string {
	switch (refusal.refused) {
		case "gone":
			return "Deleted on another till since, so nothing was recorded. Undo it.";
		case "changed":
			return "Changed on another till since, as it reads now, so nothing was recorded. Undo it, then change it again if you still want to.";
	}
}
