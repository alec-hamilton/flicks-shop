import { useEffect, useRef, useState } from "react";
import { writtenOn } from "#/admin/components/notes";
import { Badge } from "#/admin/components/ui/badge";
import { Button } from "#/admin/components/ui/button";
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "#/admin/components/ui/card";
import {
	Field,
	FieldDescription,
	FieldError,
	FieldLabel,
} from "#/admin/components/ui/field";
import { Textarea } from "#/admin/components/ui/textarea";
import { formatDay } from "#/admin/lib/format";
import { cn } from "#/admin/lib/utils";
import {
	type NoteChange,
	noteChangeProblem,
	notesListed,
} from "#/admin/lib/visit";
import type { NoteChangeRefusal } from "#/admin/server/staff/counter.server";
import type { MemberNote } from "#/admin/server/staff/notes.server";
import type { VisitHere } from "../useVisit";

/** What the Notes panel reads of the visit, and what it does to the Member's notes. */
type NotesVisit = Pick<
	VisitHere,
	"noteChanges" | "editNote" | "deleteNote" | "undoNoteChange"
>;

/**
 * Every note about the Member, newest written first, beside the visit, each with an Edit and a
 * Delete that the visit records when it's confirmed: a note being deleted is struck through and
 * one being edited shows its new text, each with an Undo, and a change confirming refused says why.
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

	return (
		<Card>
			<CardHeader className="border-b">
				<CardTitle className="text-lg">
					<h2>Notes ({notes.length})</h2>
				</CardTitle>
			</CardHeader>
			{/* Scrolling within, so a Member with years of notes doesn't push This visit off screen. */}
			<CardContent className="max-h-96 space-y-3 overflow-y-auto text-sm">
				{listed.length === 0 ? (
					<p className="text-muted-foreground">No notes.</p>
				) : (
					listed.map((note) => (
						<NoteRow
							key={note.id}
							note={note}
							change={changes.get(note.id)}
							visit={visit}
							confirming={confirming}
						/>
					))
				)}
			</CardContent>
		</Card>
	);
}

/** A note, with its change in the visit if it has one, and what Staff can do to it. */
function NoteRow({
	note,
	change,
	visit,
	confirming,
}: {
	note: MemberNote;
	change: NoteChange | undefined;
	visit: NotesVisit;
	confirming: boolean;
}) {
	const [editing, setEditing] = useState(false);
	const id = `note-${note.id}`;
	const deleting = change?.newText === null;
	const problem = change ? noteChangeProblem(change) : null;
	const undo = (
		<Button
			type="button"
			variant="ghost"
			size="xs"
			disabled={confirming}
			onClick={() => {
				setEditing(false);
				visit.undoNoteChange(note.id);
			}}
		>
			Undo
		</Button>
	);
	const del = (
		<Button
			type="button"
			variant="outline"
			size="xs"
			disabled={confirming}
			onClick={() => {
				setEditing(false);
				visit.deleteNote(note);
			}}
		>
			Delete
		</Button>
	);

	if (change?.refusal) {
		// Shown as the page has it now: Staff undo the change, then make it again if they still want it.
		return (
			<div className="space-y-1 bg-destructive/10 p-2">
				<p className="whitespace-pre-line">{note.text}</p>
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

	if (editing && !deleting) {
		return (
			<Field className="gap-1.5">
				<FieldLabel htmlFor={id} className="sr-only">
					Edit the note of {writtenOn(note)}
				</FieldLabel>
				<NoteEditBox
					id={id}
					text={change?.newText ?? note.text}
					invalid={problem !== null}
					disabled={confirming}
					onEdit={(text) => visit.editNote(note, text)}
				/>
				<FieldDescription id={`${id}-hint`}>
					To add to it, end with “Edit:” and your initials.
				</FieldDescription>
				{problem === "noText" ? <FieldError>{blankNote}</FieldError> : null}
				<div className="flex flex-wrap items-center gap-2">
					<Button
						type="button"
						variant="outline"
						size="xs"
						onClick={() => setEditing(false)}
					>
						Done
					</Button>
					{del}
					{change ? undo : null}
				</div>
			</Field>
		);
	}

	return (
		<div className="space-y-1">
			<p
				className={cn(
					"whitespace-pre-line",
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
							onClick={() => setEditing(true)}
						>
							Edit
						</Button>
						{del}
					</>
				)}
				{change ? undo : null}
			</div>
			{problem === "noText" ? (
				<p className="text-destructive">{blankNote}</p>
			) : null}
		</div>
	);
}

/** Why a note edited to nothing but spaces can't be confirmed, as Staff read it. */
const blankNote = "A note can't be blank. Delete it instead.";

/**
 * A note's text to edit, with the caret at the end, where Staff add to a note, ready to type in.
 * It shows what Staff type, spaces and all, while the visit holds only the change that makes.
 */
function NoteEditBox({
	id,
	text,
	invalid,
	disabled,
	onEdit,
}: {
	id: string;
	/** The text it opens with. */
	text: string;
	invalid: boolean;
	disabled: boolean;
	onEdit: (text: string) => void;
}) {
	const [typed, setTyped] = useState(text);
	const ref = useRef<HTMLTextAreaElement>(null);
	useEffect(() => {
		const textarea = ref.current;
		textarea?.focus();
		textarea?.setSelectionRange(textarea.value.length, textarea.value.length);
	}, []);
	return (
		<Textarea
			id={id}
			ref={ref}
			rows={3}
			aria-describedby={`${id}-hint`}
			aria-invalid={invalid}
			value={typed}
			disabled={disabled}
			onChange={(event) => {
				setTyped(event.target.value);
				onEdit(event.target.value);
			}}
		/>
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
