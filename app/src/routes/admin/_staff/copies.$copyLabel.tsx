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
import { NativeSelect } from "#/components/nativeSelect";
import { Notes } from "#/components/notes";
import { OpenCopy } from "#/components/openCopy";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "#/components/ui/dialog";
import { Label } from "#/components/ui/label";
import { useStaffFn } from "#/components/useStaffFn";
import { copyLabelTyped } from "#/lib/copyLabel";
import {
	choiceName,
	formatDay,
	formatRented,
	formatShortDay,
	formatTerms,
	memberName,
} from "#/lib/format";
import { changeCopyState, copyPage, removeCopy } from "#/server/staff/copies";
import type {
	CopyPage as CopyPageData,
	CopyRemoved,
	CopyStateChanged,
} from "#/server/staff/copies.server";

/**
 * A Copy's page: its Title, its Release and whether it's Out, with its Copy state, which Staff
 * change, and the notes about it. A Copy added by mistake, never rented and with no notes, can be
 * removed. Its address has the Copy label as written, so one typed in any case or without its
 * hyphen goes there.
 */
export const Route = createFileRoute("/admin/_staff/copies/$copyLabel")({
	beforeLoad: ({ params }) => {
		const copyLabel = copyLabelTyped(params.copyLabel);
		if (copyLabel !== params.copyLabel) {
			throw redirect({
				to: "/admin/copies/$copyLabel",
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
			<p>
				No Copy has label{" "}
				<span className="font-mono font-semibold">{copyLabel}</span>.
			</p>
			{/* Keyed by the label, so the box starts empty for each one that isn't found. */}
			<OpenCopy key={copyLabel} autoFocus />
		</div>
	);
}

function CopyPage() {
	const copy = Route.useLoaderData();

	return (
		<article className="space-y-8">
			<header>
				<h1 className="font-mono text-3xl font-bold">{copy.copyLabel}</h1>
				<p className="text-muted-foreground">
					A {choiceName(copy.release.format)} Copy of{" "}
					<Link
						to="/admin/titles/$titleNumber"
						params={{ titleNumber: String(copy.titleNumber) }}
						className="text-foreground underline underline-offset-4"
					>
						{copy.titleName}
					</Link>{" "}
					(Title {copy.titleNumber})
				</p>
			</header>

			{/* Keyed by its Copy state, so the form starts afresh whenever that changes. */}
			<CopyState key={copy.copyState.code} copy={copy} />

			<dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2">
				<dt className="text-muted-foreground">Rents for</dt>
				<dd>{formatTerms(copy.release.terms)}</dd>
				<dt className="text-muted-foreground">Bought</dt>
				<dd>
					{copy.boughtDate ? formatShortDay(copy.boughtDate) : "Not recorded"}
				</dd>
				<dt className="text-muted-foreground">Screen ratio</dt>
				<dd className="tabular-nums">{copy.screenRatio ?? "None"}</dd>
				<dt className="text-muted-foreground">Rented</dt>
				<dd>{formatRented(copy)}</dd>
			</dl>

			<Notes notes={copy.notes} />

			{copy.removable ? (
				<RemoveCopy copy={copy} />
			) : (
				<p className="text-sm text-muted-foreground">
					It's been rented or has notes, so it can't be removed.{" "}
					{copy.out
						? "Once it's back, set its Copy state to Retired to stop renting it."
						: "To stop renting it, set its Copy state to Retired."}
				</p>
			)}
		</article>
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
	const change = useStaffFn(changeCopyState);
	const [copyState, setCopyState] = useState(copy.copyState.code);
	const [refusal, setRefusal] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);
	const { out } = copy;

	return (
		<section className="space-y-3">
			{out ? (
				<p className="text-lg font-semibold">
					Out to{" "}
					<Link
						to="/admin/members/$memberNumber"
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
				className="space-y-2"
			>
				<Label htmlFor="copy-state">Copy state</Label>
				<div className="flex gap-2">
					<NativeSelect
						id="copy-state"
						value={copyState}
						disabled={out !== null}
						aria-describedby={out ? "copy-state-hint" : undefined}
						onChange={(event) => {
							const picked = copy.copyStates.find(
								(state) => state.code === event.target.value,
							);
							if (picked) {
								setCopyState(picked.code);
								setRefusal(null);
							}
						}}
					>
						{copy.copyStates.map((state) => (
							<option key={state.code} value={state.code}>
								{state.description}
							</option>
						))}
					</NativeSelect>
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
				{out ? (
					<p id="copy-state-hint" className="text-sm text-muted-foreground">
						It stays in stock while it's Out, until it's returned or Never
						returned.
					</p>
				) : null}
				{refusal ? (
					<p role="alert" className="text-sm text-destructive">
						{refusal}
					</p>
				) : null}
			</form>
		</section>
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
	const remove = useStaffFn(removeCopy);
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
				<DialogHeader>
					<DialogTitle>
						Remove <span className="font-mono">{copy.copyLabel}</span>?
					</DialogTitle>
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
										to: "/admin/titles/$titleNumber",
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
