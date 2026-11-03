import {
	createFileRoute,
	Link,
	notFound,
	redirect,
	useNavigate,
	useRouter,
} from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { AddToVisit } from "#/admin/components/addToVisit";
import { copyStateVariant } from "#/admin/components/copyStateBadge";
import { Eyebrow } from "#/admin/components/eyebrow";
import { TitleFindRow } from "#/admin/components/titleFindRow";
import { Badge } from "#/admin/components/ui/badge";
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
import {
	ToggleGroup,
	ToggleGroupItem,
} from "#/admin/components/ui/toggle-group";
import { useStaffFn } from "#/admin/components/useStaffFn";
import { copyLabelTyped } from "#/admin/lib/copyLabel";
import {
	choiceName,
	formatDay,
	formatRented,
	formatShortDay,
	formatTerms,
	memberName,
} from "#/admin/lib/format";
import {
	changeCopyState,
	copyPage,
	removeCopy,
} from "#/admin/server/staff/copies";
import type {
	CopyPage as CopyPageData,
	CopyRemoved,
	CopyStateChanged,
} from "#/admin/server/staff/copies.server";
import type { Note } from "#/admin/server/staff/notes.server";

/**
 * A Copy's page: its Title, its Release and whether it's Out, with its Copy state, which Staff
 * change, and the notes about it, and Add to visit while it's in stock. A Copy added by mistake,
 * never rented and with no notes, can be removed. Its address has the Copy label as written, so
 * one typed in any case or without its hyphen goes there.
 */
export const Route = createFileRoute("/_admin/_staff/copies/$copyLabel")({
	beforeLoad: ({ params }) => {
		const copyLabel = copyLabelTyped(params.copyLabel);
		if (copyLabel !== params.copyLabel) {
			throw redirect({
				to: "/copies/$copyLabel",
				params: { copyLabel },
				replace: true,
			});
		}
	},
	loader: async ({ params }) => {
		const page = await copyPage({ data: { copyLabel: params.copyLabel } });
		if (!page) {
			throw notFound();
		}
		return page;
	},
	component: CopyPage,
	notFoundComponent: NoSuchCopy,
});

function NoSuchCopy() {
	const { copyLabel } = Route.useParams();
	return (
		<div className="space-y-6">
			{/* Keyed by the label, so the boxes start empty for each one that isn't found. */}
			<TitleFindRow key={copyLabel} autoFocus="copy" />
			<p>
				No Copy has label <span className="font-semibold">{copyLabel}</span>.
			</p>
		</div>
	);
}

function CopyPage() {
	const copy = Route.useLoaderData();

	return (
		<article className="space-y-6">
			{/* Keyed by the Copy, so the boxes start empty on each Copy opened. */}
			<TitleFindRow key={copy.copyLabel} />

			<header className="space-y-1.5">
				<Eyebrow>
					<Link
						to="/titles/$titleNumber"
						params={{ titleNumber: String(copy.titleNumber) }}
						className="underline underline-offset-4"
					>
						{copy.titleName} ({copy.titleNumber})
					</Link>{" "}
					· {choiceName(copy.release.format)}
				</Eyebrow>
				<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
					<h1 className="text-3xl font-bold">{copy.copyLabel}</h1>
					<Badge variant={copyStateVariant(copy.copyState.code)}>
						{copy.copyState.description}
					</Badge>
					{copy.out ? (
						<Badge variant="info">Out</Badge>
					) : (
						<span className="text-muted-foreground">Not Out</span>
					)}
					{copy.copyState.code === "in_stock" ? (
						<AddToVisit copyLabel={copy.copyLabel} />
					) : null}
				</div>
			</header>

			<div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
				<div className="min-w-0 space-y-6">
					{/* Keyed by its Copy state, so the form starts afresh whenever that changes. */}
					<CopyState key={copy.copyState.code} copy={copy} />
				</div>

				<aside className="min-w-0 space-y-6">
					<Card>
						<CardHeader className="border-b">
							<CardTitle className="text-lg">
								<h2>Details</h2>
							</CardTitle>
						</CardHeader>
						<CardContent>
							<dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
								<dt className="text-muted-foreground">Bought</dt>
								<dd>
									{copy.boughtDate
										? formatShortDay(copy.boughtDate)
										: "Not recorded"}
								</dd>
								<dt className="text-muted-foreground">Screen ratio</dt>
								<dd className="tabular-nums">
									{copy.screenRatio ? `${copy.screenRatio}:1` : "None"}
								</dd>
								<dt className="text-muted-foreground">Rents for</dt>
								<dd>{formatTerms(copy.release.terms)}</dd>
								<dt className="text-muted-foreground">Rented</dt>
								<dd>{formatRented(copy)}</dd>
							</dl>
						</CardContent>
					</Card>

					<Card>
						<CardHeader className="border-b">
							<CardTitle className="text-lg">
								<h2>Notes</h2>
							</CardTitle>
						</CardHeader>
						<CardContent>
							<CopyNotes notes={copy.notes} />
						</CardContent>
					</Card>

					<Card>
						<CardHeader className="border-b">
							<CardTitle className="text-lg">
								<h2>Remove this Copy</h2>
							</CardTitle>
						</CardHeader>
						<CardContent className="space-y-3">
							{copy.removable ? (
								<RemoveCopy copy={copy} />
							) : (
								<>
									<p className="text-sm">
										It's been rented or has notes, so it can't be removed.{" "}
										{copy.out
											? "Once it's back, set its Copy state to Retired to stop renting it."
											: copy.copyState.code === "retired"
												? null
												: "To stop renting it, set its Copy state to Retired."}
									</p>
									<Button
										type="button"
										variant="outline"
										disabled
										aria-describedby="remove-copy-hint"
									>
										Remove Copy
									</Button>
								</>
							)}
							<p
								id="remove-copy-hint"
								className="text-sm text-muted-foreground"
							>
								Only a Copy added by mistake, never rented and with no notes,
								can be removed.
							</p>
						</CardContent>
					</Card>
				</aside>
			</div>
		</article>
	);
}

/** What Staff wrote about the Copy, in the order given, each with the day it was written. */
function CopyNotes({ notes }: { notes: Note[] }) {
	if (notes.length === 0) {
		return <p className="text-sm text-muted-foreground">No notes.</p>;
	}
	return (
		<ul className="space-y-2 text-sm">
			{notes.map((note, index) => (
				// The notes never change order on the page, so their places are their keys.
				// biome-ignore lint/suspicious/noArrayIndexKey: see above
				<li key={index} className="border-l-2 pl-3">
					<p className="whitespace-pre-line">{note.text}</p>
					<p className="text-muted-foreground">
						{note.writtenDate ? formatDay(note.writtenDate) : "Date unknown"}
					</p>
				</li>
			))}
		</ul>
	);
}

/** Why changing a Copy's Copy state was refused, as Staff read it. */
const copyStateNotChanged: Record<
	Exclude<CopyStateChanged, { changed: true }>["reason"],
	string
> = {
	out: "It's Out now, so it stays in stock until it's returned or Never returned.",
	noSuchCopy: "No Copy has this label any more.",
};

/**
 * Who has the Copy if it's Out, and when it's due, then its Copy state, which Staff change. A
 * Copy that's Out stays in stock until it's returned or Never returned.
 */
function CopyState({ copy }: { copy: CopyPageData }) {
	const router = useRouter();
	const change = useStaffFn(changeCopyState, "Couldn't save the Copy state");
	const [copyState, setCopyState] = useState(copy.copyState.code);
	const [refusal, setRefusal] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);
	const { out } = copy;

	return (
		<Card>
			<CardHeader className="border-b">
				<CardTitle className="text-lg">
					<h2 id="copy-state-heading">Copy state</h2>
				</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">
				{out ? (
					<p className="text-lg font-semibold">
						Out to{" "}
						<Link
							to="/members/$memberNumber"
							params={{ memberNumber: String(out.member.memberNumber) }}
							className="underline underline-offset-4"
						>
							{memberName(out.member) || "A Member"} ({out.member.memberNumber})
						</Link>
						, {out.dueDate ? `due ${formatDay(out.dueDate)}` : "no due date"}
					</p>
				) : null}
				<form
					onSubmit={async (event) => {
						event.preventDefault();
						setRefusal(null);
						setSaving(true);
						try {
							const outcome = await change({
								data: { copyLabel: copy.copyLabel, copyState },
							});
							if (outcome?.changed === false) {
								setRefusal(copyStateNotChanged[outcome.reason]);
							} else if (outcome) {
								toast.success("Copy state saved");
								await router.invalidate();
							}
						} finally {
							setSaving(false);
						}
					}}
					className="space-y-3"
				>
					<div className="flex flex-wrap items-end gap-3">
						<ToggleGroup
							type="single"
							variant="outline"
							spacing={1.5}
							className="flex-wrap"
							value={copyState}
							onValueChange={(next) => {
								const picked = copy.copyStates.find(
									(state) => state.code === next,
								);
								if (picked) {
									setCopyState(picked.code);
									setRefusal(null);
								}
							}}
							disabled={out !== null}
							aria-labelledby="copy-state-heading"
							aria-describedby="copy-state-hint"
						>
							{copy.copyStates.map((state) => (
								<ToggleGroupItem key={state.code} value={state.code}>
									{state.description}
								</ToggleGroupItem>
							))}
						</ToggleGroup>
						<Button
							type="submit"
							variant="outline"
							disabled={
								out !== null || saving || copyState === copy.copyState.code
							}
						>
							Save
						</Button>
					</div>
					<p id="copy-state-hint" className="text-sm text-muted-foreground">
						Out isn't a state: a Copy shows as Out while it's rented. An Out
						Copy's state can't change until it's returned or Never returned.
					</p>
					{refusal ? (
						<p role="alert" className="text-sm text-destructive">
							{refusal}
						</p>
					) : null}
				</form>
			</CardContent>
		</Card>
	);
}

/** Why removing a Copy was refused, as Staff read it. */
const copyNotRemoved: Record<
	Exclude<CopyRemoved, { removed: true }>["reason"],
	string
> = {
	hasHistory:
		"It's been rented or has notes now, so it can't be removed. Set its Copy state to Retired instead.",
	noSuchCopy: "No Copy has this label any more.",
};

/** Removing a Copy added by mistake, after Staff confirm it in a dialog, then going to its Title. */
function RemoveCopy({ copy }: { copy: CopyPageData }) {
	const navigate = useNavigate();
	const remove = useStaffFn(removeCopy, "Couldn't remove the Copy");
	const [open, setOpen] = useState(false);
	const [refusal, setRefusal] = useState<string | null>(null);
	const [removing, setRemoving] = useState(false);
	return (
		<Dialog
			open={open}
			onOpenChange={(opening) => {
				setOpen(opening);
				setRefusal(null);
			}}
		>
			<DialogTrigger asChild>
				<Button type="button" variant="outline">
					Remove Copy…
				</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader destructive>
					<DialogTitle>Remove {copy.copyLabel}?</DialogTitle>
					<DialogDescription>
						Only for a Copy added by mistake: it goes completely, as if it had
						never been added. To stop renting a Copy the shop had, set its Copy
						state to Retired instead.
					</DialogDescription>
				</DialogHeader>
				{refusal ? (
					<p role="alert" className="text-sm text-destructive">
						{refusal}
					</p>
				) : null}
				<DialogFooter>
					<DialogClose asChild>
						<Button type="button" variant="outline">
							Cancel
						</Button>
					</DialogClose>
					<Button
						type="button"
						variant="destructive"
						disabled={removing || refusal !== null}
						onClick={async () => {
							setRemoving(true);
							try {
								const outcome = await remove({
									data: { copyLabel: copy.copyLabel },
								});
								if (outcome?.removed === false) {
									setRefusal(copyNotRemoved[outcome.reason]);
								} else if (outcome) {
									toast.success(`${copy.copyLabel} removed`);
									await navigate({
										to: "/titles/$titleNumber",
										params: { titleNumber: String(copy.titleNumber) },
									});
								}
							} finally {
								setRemoving(false);
							}
						}}
					>
						Remove Copy
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
