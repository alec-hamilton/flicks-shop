import { formatDay } from "#/lib/format";
import type { Note } from "#/server/staff/notes.server";

/** What Staff wrote about a Member or a Copy, in the order given, each with the day it was written. */
export function Notes({ notes }: { notes: Note[] }) {
	return (
		<section>
			<h2 className="mb-2 text-xl font-semibold">Notes</h2>
			{notes.length === 0 ? (
				<p className="text-muted-foreground">No notes.</p>
			) : (
				<ul className="space-y-2">
					{notes.map((note, index) => (
						// The notes never change order on the page, so their places are their keys.
						// biome-ignore lint/suspicious/noArrayIndexKey: see above
						<li key={index} className="border-l-2 pl-3">
							<p className="whitespace-pre-line">{note.text}</p>
							<p className="text-sm text-muted-foreground">{writtenOn(note)}</p>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}

/**
 * Notes as rows running to the edges of a Card, in the order given, each with the day it was
 * written first, so a long list reads down its dates.
 */
export function NotesByDate({ notes }: { notes: Note[] }) {
	return (
		<ul className="divide-y">
			{notes.map((note, index) => (
				// The notes never change order on the page, so their places are their keys.
				<li
					// biome-ignore lint/suspicious/noArrayIndexKey: see above
					key={index}
					className="grid gap-x-4 gap-y-1 px-6 py-3 sm:grid-cols-[9rem_minmax(0,1fr)]"
				>
					<p className="text-sm text-muted-foreground sm:pt-px">
						{writtenOn(note)}
					</p>
					<p className="whitespace-pre-line">{note.text}</p>
				</li>
			))}
		</ul>
	);
}

/** The day a note was written, as Staff read it. */
export function writtenOn(note: Note): string {
	return note.writtenDate ? formatDay(note.writtenDate) : "Date unknown";
}
