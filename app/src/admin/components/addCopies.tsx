import { useForm } from "@tanstack/react-form";
import { useRouter } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { Eyebrow } from "#/admin/components/eyebrow";
import { problemWith, TextField } from "#/admin/components/textField";
import { Button } from "#/admin/components/ui/button";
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
import { useStaffFn } from "#/admin/components/useStaffFn";
import {
	boughtDate,
	copyCount,
	parseCopyCount,
	parseScreenRatio,
	screenRatio,
} from "#/admin/lib/copyDetails";
import { choiceName } from "#/admin/lib/format";
import { addCopiesButtonText } from "#/admin/lib/titleReleases";
import { addCopies } from "#/admin/server/staff/copies";
import type { CopiesAdded } from "#/admin/server/staff/copies.server";
import type { TitleRelease } from "#/admin/server/staff/releases.server";

/** Why adding Copies was refused, as Staff read it. */
function copiesNotAdded(
	refused: Exclude<CopiesAdded, { added: true }>,
): string {
	switch (refused.reason) {
		case "noSuchRelease":
			return "That Release is no longer in the catalogue.";
		case "noLabelsLeft":
			return refused.labelsLeft === 0
				? "The Title has no Copy labels left for Copies in this Format, so none was added."
				: `The Title has only ${refused.labelsLeft} Copy ${refused.labelsLeft === 1 ? "label" : "labels"} left for Copies in this Format, so none was added.`;
	}
}

/**
 * Adding a box of Copies to a Release, in a dialog that then shows their new Copy labels to write
 * on the discs.
 */
export function AddCopies({
	titleNumber,
	titleName,
	release,
}: {
	titleNumber: number;
	titleName: string;
	release: TitleRelease;
}) {
	const eyebrow = (
		<Eyebrow>
			{titleName} · {choiceName(release.format)}
		</Eyebrow>
	);
	const [open, setOpen] = useState(false);
	const [copyLabels, setCopyLabels] = useState<string[] | null>(null);
	return (
		<Dialog
			open={open}
			onOpenChange={(opening) => {
				setOpen(opening);
				setCopyLabels(null);
			}}
		>
			<DialogTrigger asChild>
				<Button type="button">Add Copies…</Button>
			</DialogTrigger>
			<DialogContent className="sm:max-w-xl">
				{copyLabels ? (
					<NewCopyLabels eyebrow={eyebrow} copyLabels={copyLabels} />
				) : (
					<NewCopiesForm
						eyebrow={eyebrow}
						titleNumber={titleNumber}
						release={release}
						onAdded={setCopyLabels}
					/>
				)}
			</DialogContent>
		</Dialog>
	);
}

/**
 * The dialog's form: how many Copies, the day they were bought and their screen ratio, starting as
 * new Copies of the Release do. The dialog's content goes when it closes, so each opening starts
 * afresh.
 */
function NewCopiesForm({
	eyebrow,
	titleNumber,
	release,
	onAdded,
}: {
	/** What the dialog's title belongs to: the Title and the Release's Format. */
	eyebrow: ReactNode;
	titleNumber: number;
	release: TitleRelease;
	onAdded: (copyLabels: string[]) => void;
}) {
	const router = useRouter();
	const add = useStaffFn(addCopies, "Couldn't add the Copies");
	const [refusal, setRefusal] = useState<string | null>(null);
	const form = useForm({
		defaultValues: {
			count: "1",
			boughtDate: release.newCopies.boughtDate,
			screenRatio: release.newCopies.screenRatio ?? "",
		},
		onSubmit: async ({ value }) => {
			setRefusal(null);
			const count = parseCopyCount(value.count);
			if (count === null) {
				return;
			}
			const outcome = await add({
				data: {
					titleNumber,
					formatCode: release.format.code,
					count,
					boughtDate: value.boughtDate,
					screenRatio: parseScreenRatio(value.screenRatio),
				},
			});
			if (outcome?.added === false) {
				setRefusal(copiesNotAdded(outcome));
			} else if (outcome) {
				onAdded(outcome.copyLabels);
				await router.invalidate();
			}
		},
	});

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				void form.handleSubmit();
			}}
			className="space-y-4"
		>
			<DialogHeader>
				<div className="space-y-1">
					{eyebrow}
					<DialogTitle>Add Copies</DialogTitle>
				</div>
				<DialogDescription>
					They go in stock, each with the next Copy label, which you'll see once
					they're added.
				</DialogDescription>
			</DialogHeader>
			<div className="grid gap-4 sm:grid-cols-[9rem_11rem_minmax(0,1fr)]">
				<form.Field
					name="count"
					validators={{
						onSubmit: ({ value }) =>
							problemWith(copyCount, parseCopyCount(value)),
					}}
				>
					{(field) => (
						<TextField
							field={field}
							label="How many"
							inputMode="numeric"
							className="w-28 tabular-nums"
						/>
					)}
				</form.Field>
				<form.Field
					name="boughtDate"
					validators={{
						// New Copies start bought today.
						onSubmit: ({ value }) =>
							problemWith(boughtDate(release.newCopies.boughtDate), value),
					}}
				>
					{(field) => (
						<TextField
							field={field}
							label="Bought"
							type="date"
							className="w-44"
						/>
					)}
				</form.Field>
				<form.Field
					name="screenRatio"
					validators={{
						onSubmit: ({ value }) =>
							problemWith(screenRatio.nullable(), parseScreenRatio(value)),
					}}
				>
					{(field) => (
						<TextField
							field={field}
							label="Screen ratio"
							hint="Such as 1.85. Leave it blank if you don't know it."
							inputMode="decimal"
							className="w-28 tabular-nums"
						/>
					)}
				</form.Field>
			</div>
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
				<form.Subscribe
					selector={(state) =>
						[state.isSubmitting, state.values.count] as const
					}
				>
					{([isSubmitting, count]) => (
						<Button type="submit" disabled={isSubmitting}>
							{addCopiesButtonText(count)}
						</Button>
					)}
				</form.Subscribe>
			</DialogFooter>
		</form>
	);
}

/** The Copy labels of the Copies just added, to write on the discs. */
function NewCopyLabels({
	eyebrow,
	copyLabels,
}: {
	eyebrow: ReactNode;
	copyLabels: string[];
}) {
	const one = copyLabels.length === 1;
	return (
		<div className="space-y-4">
			<DialogHeader>
				<div className="space-y-1">
					{eyebrow}
					<DialogTitle>{one ? "Copy added" : "Copies added"}</DialogTitle>
				</div>
				<DialogDescription>
					{one
						? "Write its label on the disc:"
						: "Write their labels on the discs:"}
				</DialogDescription>
			</DialogHeader>
			<ul className="flex flex-wrap gap-2.5">
				{copyLabels.map((label) => (
					<li key={label} className="bg-canvas px-4 py-2 font-bold bevel-field">
						{label}
					</li>
				))}
			</ul>
			<DialogFooter>
				<DialogClose asChild>
					<Button type="button" autoFocus>
						Done
					</Button>
				</DialogClose>
			</DialogFooter>
		</div>
	);
}
