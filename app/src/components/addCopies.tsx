import { useForm } from "@tanstack/react-form";
import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { problemWith, TextField } from "#/components/textField";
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
import { useStaffFn } from "#/components/useStaffFn";
import {
	boughtDate,
	copyCount,
	parseCopyCount,
	parseScreenRatio,
	screenRatio,
} from "#/lib/copyDetails";
import { choiceName } from "#/lib/format";
import { addCopies } from "#/server/staff/copies";
import type { CopiesAdded } from "#/server/staff/copies.server";
import type { TitleRelease } from "#/server/staff/releases.server";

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
	release,
}: {
	titleNumber: number;
	release: TitleRelease;
}) {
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
				<Button type="button" variant="outline" size="sm">
					Add Copies…
				</Button>
			</DialogTrigger>
			<DialogContent>
				{copyLabels ? (
					<NewCopyLabels copyLabels={copyLabels} />
				) : (
					<NewCopiesForm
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
	titleNumber,
	release,
	onAdded,
}: {
	titleNumber: number;
	release: TitleRelease;
	onAdded: (copyLabels: string[]) => void;
}) {
	const router = useRouter();
	const add = useStaffFn(addCopies);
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
				<DialogTitle>Add {choiceName(release.format)} Copies</DialogTitle>
				<DialogDescription>
					They go in stock, each with the next Copy label, which you'll see once
					they're added.
				</DialogDescription>
			</DialogHeader>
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
					onSubmit: ({ value }) => problemWith(boughtDate, value),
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
				<form.Subscribe selector={(state) => state.isSubmitting}>
					{(isSubmitting) => (
						<Button type="submit" disabled={isSubmitting}>
							Add Copies
						</Button>
					)}
				</form.Subscribe>
			</DialogFooter>
		</form>
	);
}

/** The Copy labels of the Copies just added, to write on the discs. */
function NewCopyLabels({ copyLabels }: { copyLabels: string[] }) {
	const one = copyLabels.length === 1;
	return (
		<div className="space-y-4">
			<DialogHeader>
				<DialogTitle>{one ? "Copy added" : "Copies added"}</DialogTitle>
				<DialogDescription>
					{one
						? "Write its label on the disc:"
						: "Write their labels on the discs:"}
				</DialogDescription>
			</DialogHeader>
			<ul className="space-y-1 font-mono text-2xl font-semibold">
				{copyLabels.map((label) => (
					<li key={label}>{label}</li>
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
