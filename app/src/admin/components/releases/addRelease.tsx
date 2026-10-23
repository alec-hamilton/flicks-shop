import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Eyebrow } from "#/admin/components/eyebrow";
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
import {
	Field,
	FieldDescription,
	FieldError,
	FieldLabel,
} from "#/admin/components/ui/field";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/admin/components/ui/select";
import { useStaffFn } from "#/admin/components/useStaffFn";
import { choiceName, formatTerms } from "#/admin/lib/format";
import type { ReleaseTerms } from "#/admin/lib/releaseTerms";
import { termsKind } from "#/admin/lib/titleReleases";
import { addRelease } from "#/admin/server/staff/releases";
import type { NewReleaseChoices } from "#/admin/server/staff/releases.server";
import { inNewTitleRun } from "#/shared/titleNumber";
import type { ReleasesTitle } from "./releasesTitle";

/** Why adding a Release was refused, as Staff read it. */
const releaseNotAdded = {
	formatTaken: "The Title has a Release in that Format already.",
	noSuchTitle: "The Title is no longer in the catalogue.",
	noSuchFormat: "The shop no longer has that Format.",
} as const;

/** Adding a Release in a Format the Title has none in, in a dialog. */
export function AddRelease({
	title,
	choices,
}: {
	title: ReleasesTitle;
	choices: NewReleaseChoices;
}) {
	const { titleNumber } = title;
	const router = useRouter();
	const add = useStaffFn(addRelease, "Couldn't add the Release");
	const [open, setOpen] = useState(false);
	const [formatCode, setFormatCode] = useState("");
	const [refusal, setRefusal] = useState<string | null>(null);
	const [adding, setAdding] = useState(false);
	if (choices.formats.length === 0) {
		return null;
	}
	return (
		<Dialog
			open={open}
			onOpenChange={(opening) => {
				setOpen(opening);
				setFormatCode("");
				setRefusal(null);
			}}
		>
			<DialogTrigger asChild>
				<Button type="button" variant="outline">
					Add a Release…
				</Button>
			</DialogTrigger>
			<DialogContent>
				<form
					onSubmit={async (event) => {
						event.preventDefault();
						if (formatCode === "") {
							setRefusal("Pick its Format.");
							return;
						}
						setAdding(true);
						try {
							const outcome = await add({ data: { titleNumber, formatCode } });
							if (outcome?.added === false) {
								setRefusal(releaseNotAdded[outcome.reason]);
							} else if (outcome) {
								setOpen(false);
								toast.success("Release added");
								await router.invalidate();
							}
						} finally {
							setAdding(false);
						}
					}}
					className="space-y-4"
				>
					<DialogHeader>
						<div className="space-y-1">
							<Eyebrow>
								{title.titleName} · {titleNumber}
							</Eyebrow>
							<DialogTitle>Add a Release</DialogTitle>
						</div>
						<DialogDescription>
							<StartingTerms titleNumber={titleNumber} terms={choices.terms} />{" "}
							You can change them after.
						</DialogDescription>
					</DialogHeader>
					<Field>
						<FieldLabel htmlFor="release-format">Format</FieldLabel>
						<Select
							value={formatCode}
							onValueChange={(value) => {
								setFormatCode(value);
								setRefusal(null);
							}}
						>
							<SelectTrigger
								id="release-format"
								autoFocus
								aria-describedby="release-format-hint"
								aria-invalid={refusal !== null && formatCode === ""}
							>
								<SelectValue placeholder="Pick a Format…" />
							</SelectTrigger>
							<SelectContent>
								{choices.formats.map((format) => (
									<SelectItem key={format.code} value={format.code}>
										{choiceName(format)}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<FieldDescription id="release-format-hint">
							Only Formats it has no Release in yet.
						</FieldDescription>
						{refusal ? <FieldError>{refusal}</FieldError> : null}
					</Field>
					<DialogFooter>
						<DialogClose asChild>
							<Button type="button" variant="outline">
								Cancel
							</Button>
						</DialogClose>
						<Button type="submit" disabled={adding}>
							Add Release
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

/**
 * The terms a new Release of the Title starts on, saying which of the shop's usual terms they are
 * and, for new-Title terms, why.
 */
function StartingTerms({
	titleNumber,
	terms,
}: {
	titleNumber: number;
	terms: ReleaseTerms;
}) {
	switch (termsKind(terms)) {
		case "newTitle":
			return inNewTitleRun(titleNumber)
				? `It starts on new-Title terms, as ${titleNumber} is in the new-Title run: ${formatTerms(terms)}.`
				: `It starts on new-Title terms: ${formatTerms(terms)}.`;
		case "backCatalogue":
			return `It starts on back-catalogue terms: ${formatTerms(terms)}.`;
		case null:
			return `It starts at ${formatTerms(terms)}.`;
	}
}
