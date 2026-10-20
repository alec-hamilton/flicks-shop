import { useForm } from "@tanstack/react-form";
import { Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { AddCopies } from "#/components/addCopies";
import { copyStateVariant } from "#/components/copyStateBadge";
import { Eyebrow } from "#/components/eyebrow";
import { problemWith, TextField } from "#/components/textField";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
	Card,
	CardAction,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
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
import {
	Field,
	FieldDescription,
	FieldError,
	FieldLabel,
} from "#/components/ui/field";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { useStaffFn } from "#/components/useStaffFn";
import {
	choiceName,
	formatDay,
	formatPence,
	formatShortDay,
	formatTerms,
	memberName,
} from "#/lib/format";
import { parsePounds, penceAsPounds } from "#/lib/pounds";
import {
	loanPeriodDays,
	overdueRatePence,
	parseLoanPeriod,
	type ReleaseTerms,
	rentalPricePence,
} from "#/lib/releaseTerms";
import { inNewFilmRun } from "#/lib/titleNumber";
import {
	copiesInListOrder,
	copyStateCodeNamed,
	termsKind,
} from "#/lib/titleReleases";
import { cn } from "#/lib/utils";
import {
	addRelease,
	removeRelease,
	updateReleaseTerms,
} from "#/server/staff/releases";
import type {
	NewReleaseChoices,
	ReleaseCopy,
	ReleaseRemoved,
	TitleRelease,
} from "#/server/staff/releases.server";

/**
 * A Title's Releases, each with its terms, which Staff can change, and its Copies, with who has
 * each one Out, each opening its Copy's page. Staff add a Release in a Format it has none in, and
 * Copies to a Release, and remove a Release with no Copies.
 */
export function TitleReleases({
	titleNumber,
	titleName,
	releases,
	newReleaseChoices,
}: {
	titleNumber: number;
	titleName: string;
	releases: TitleRelease[];
	newReleaseChoices: NewReleaseChoices;
}) {
	const title = { titleNumber, titleName };
	return (
		<section className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h2 className="text-xl font-semibold">Releases and Copies</h2>
				<AddRelease title={title} choices={newReleaseChoices} />
			</div>
			{releases.length === 0 ? (
				<p className="text-muted-foreground">
					The shop has no Release of it yet.
				</p>
			) : (
				releases.map((release) => (
					<Release key={release.format.code} title={title} release={release} />
				))
			)}
		</section>
	);
}

/** The Title whose Releases these are, as their dialogs name it. */
type ReleasesTitle = { titleNumber: number; titleName: string };

/** One Release: its Format, its terms and its Copies, which Staff add to, or remove it if it has none. */
function Release({
	title,
	release,
}: {
	title: ReleasesTitle;
	release: TitleRelease;
}) {
	const { titleNumber } = title;
	return (
		<Card className="gap-0 py-0">
			<CardHeader className="border-b py-4 [.border-b]:pb-4">
				<CardTitle className="text-lg">
					<h3>{choiceName(release.format)}</h3>
				</CardTitle>
				<CardDescription className="col-start-1">
					<Terms terms={release.terms} />
				</CardDescription>
				{/* Under the terms on a narrow screen, so they keep the Card's width. */}
				<CardAction className="col-start-1 row-span-1 row-start-3 flex flex-wrap gap-2 justify-self-start sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:justify-end sm:justify-self-end">
					<EditTerms title={title} release={release} />
					<AddCopies
						titleNumber={titleNumber}
						titleName={title.titleName}
						release={release}
					/>
					{release.copies.length === 0 ? (
						<RemoveRelease titleNumber={titleNumber} release={release} />
					) : null}
				</CardAction>
			</CardHeader>
			{release.copies.length === 0 ? (
				<CardContent className="py-4">
					<p className="text-muted-foreground">No Copies.</p>
				</CardContent>
			) : (
				<CardContent className="pb-4">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Copy label</TableHead>
								<TableHead>State</TableHead>
								<TableHead>Out to</TableHead>
								<TableHead>Bought</TableHead>
								<TableHead className="text-right">Screen ratio</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{copiesInListOrder(release.copies).map((copy) => (
								<CopyRow key={copy.copyLabel} copy={copy} />
							))}
						</TableBody>
					</Table>
				</CardContent>
			)}
		</Card>
	);
}

/**
 * A Release's terms, the amounts picked out, and which of the shop's usual terms they are, if
 * either.
 */
function Terms({ terms }: { terms: ReleaseTerms }) {
	const kind = termsKind(terms);
	return (
		<p className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums [&_strong]:text-foreground">
			<span>
				<strong>{formatPence(terms.rentalPricePence)}</strong> for{" "}
				<strong>
					{terms.loanPeriodDays === 1
						? "1 day"
						: `${terms.loanPeriodDays} days`}
				</strong>{" "}
				· <strong>{formatPence(terms.overdueRatePence)}</strong> a day Overdue
			</span>
			{kind ? (
				<Badge variant="secondary">
					{kind === "newFilm" ? "New-film terms" : "Back-catalogue terms"}
				</Badge>
			) : null}
		</p>
	);
}

/**
 * A Copy's row: its Copy state, and Out while it's rented, with who has it and when it's due, or
 * on the shelf while it's in stock, then when it was bought and its screen ratio. A Retired one is
 * muted.
 */
function CopyRow({ copy }: { copy: ReleaseCopy }) {
	const { out } = copy;
	const copyState = copyStateCodeNamed(copy.copyState);
	return (
		<TableRow className={cn(copyState === "retired" && "text-bevel-dark")}>
			<TableCell>
				<Link
					to="/admin/copies/$copyLabel"
					params={{ copyLabel: copy.copyLabel }}
					className="underline underline-offset-4"
				>
					{copy.copyLabel}
				</Link>
			</TableCell>
			<TableCell>
				<span className="flex gap-1.5">
					<Badge variant={copyState ? copyStateVariant(copyState) : "outline"}>
						{copy.copyState}
					</Badge>
					{out ? <Badge variant="info">Out</Badge> : null}
				</span>
			</TableCell>
			<TableCell className="whitespace-normal">
				{out ? (
					<>
						<Link
							to="/admin/members/$memberNumber"
							params={{ memberNumber: String(out.member.memberNumber) }}
							className="underline underline-offset-4"
						>
							{memberName(out.member) || "A Member"} ({out.member.memberNumber})
						</Link>
						,{" "}
						<span className="whitespace-nowrap">
							{out.dueDate ? `due ${formatDay(out.dueDate)}` : "no due date"}
						</span>
					</>
				) : copyState === "in_stock" ? (
					<span className="whitespace-nowrap text-muted-foreground">
						On the shelf
					</span>
				) : null}
			</TableCell>
			<TableCell>
				{copy.boughtDate ? formatShortDay(copy.boughtDate) : null}
			</TableCell>
			<TableCell className="text-right tabular-nums">
				{copy.screenRatio ? `${copy.screenRatio}:1` : null}
			</TableCell>
		</TableRow>
	);
}

/** Why adding a Release was refused, as Staff read it. */
const releaseNotAdded = {
	formatTaken: "The Title has a Release in that Format already.",
	noSuchTitle: "The Title is no longer in the catalogue.",
	noSuchFormat: "The shop no longer has that Format.",
} as const;

/** Adding a Release in a Format the Title has none in, in a dialog. */
function AddRelease({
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
 * and, for new-film terms, why.
 */
function StartingTerms({
	titleNumber,
	terms,
}: {
	titleNumber: number;
	terms: ReleaseTerms;
}) {
	switch (termsKind(terms)) {
		case "newFilm":
			return inNewFilmRun(titleNumber)
				? `It starts on new-film terms, as ${titleNumber} is in the new-film run: ${formatTerms(terms)}.`
				: `It starts on new-film terms: ${formatTerms(terms)}.`;
		case "backCatalogue":
			return `It starts on back-catalogue terms: ${formatTerms(terms)}.`;
		case null:
			return `It starts at ${formatTerms(terms)}.`;
	}
}

/** Why removing a Release was refused, as Staff read it. */
const releaseNotRemoved: Record<
	Exclude<ReleaseRemoved, { removed: true }>["reason"],
	string
> = {
	hasCopies: "It has Copies now, so it can't be removed.",
	noSuchRelease: "That Release is no longer in the catalogue.",
};

/** Removing a Release with no Copies, added by mistake, after Staff confirm it in a dialog. */
function RemoveRelease({
	titleNumber,
	release,
}: {
	titleNumber: number;
	release: TitleRelease;
}) {
	const router = useRouter();
	const remove = useStaffFn(removeRelease, "Couldn't remove the Release");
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
					Remove Release…
				</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader destructive>
					<DialogTitle>
						Remove the {choiceName(release.format)} Release?
					</DialogTitle>
					<DialogDescription>
						It has no Copies, so it goes completely. You can add a Release in
						this Format again later.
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
									data: { titleNumber, formatCode: release.format.code },
								});
								if (outcome?.removed === false) {
									setRefusal(releaseNotRemoved[outcome.reason]);
								} else if (outcome) {
									setOpen(false);
									toast.success("Release removed");
									await router.invalidate();
								}
							} finally {
								setRemoving(false);
							}
						}}
					>
						Remove Release
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

/** Changing a Release's terms, in a dialog. */
function EditTerms({
	title,
	release,
}: {
	title: ReleasesTitle;
	release: TitleRelease;
}) {
	const [open, setOpen] = useState(false);
	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<Button type="button" variant="outline">
					Edit terms…
				</Button>
			</DialogTrigger>
			<DialogContent className="sm:max-w-xl">
				<TermsForm
					title={title}
					release={release}
					onSaved={() => setOpen(false)}
				/>
			</DialogContent>
		</Dialog>
	);
}

/**
 * The terms dialog's form: rental price, loan period and overdue rate, starting as the Release
 * has them. The dialog's content goes when it closes, so each opening starts afresh.
 */
function TermsForm({
	title,
	release,
	onSaved,
}: {
	title: ReleasesTitle;
	release: TitleRelease;
	onSaved: () => void;
}) {
	const { titleNumber } = title;
	const router = useRouter();
	const update = useStaffFn(updateReleaseTerms, "Couldn't save the terms");
	const [refusal, setRefusal] = useState<string | null>(null);
	const form = useForm({
		defaultValues: {
			rentalPrice: penceAsPounds(release.terms.rentalPricePence),
			loanPeriod: String(release.terms.loanPeriodDays),
			overdueRate: penceAsPounds(release.terms.overdueRatePence),
		},
		onSubmit: async ({ value }) => {
			setRefusal(null);
			const terms = {
				rentalPricePence: parsePounds(value.rentalPrice),
				loanPeriodDays: parseLoanPeriod(value.loanPeriod),
				overdueRatePence: parsePounds(value.overdueRate),
			};
			if (
				terms.rentalPricePence === null ||
				terms.loanPeriodDays === null ||
				terms.overdueRatePence === null
			) {
				return;
			}
			const outcome = await update({
				data: {
					titleNumber,
					formatCode: release.format.code,
					rentalPricePence: terms.rentalPricePence,
					loanPeriodDays: terms.loanPeriodDays,
					overdueRatePence: terms.overdueRatePence,
				},
			});
			if (outcome?.updated === false) {
				setRefusal("That Release is no longer in the catalogue.");
			} else if (outcome) {
				onSaved();
				toast.success("Terms saved");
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
					<Eyebrow>
						{title.titleName} · {choiceName(release.format)}
					</Eyebrow>
					<DialogTitle>Edit terms</DialogTitle>
				</div>
				<DialogDescription>
					What it rents for from now. Rentals already Out keep the terms they
					went out with.
				</DialogDescription>
			</DialogHeader>
			<div className="grid gap-4 sm:grid-cols-3">
				<form.Field
					name="rentalPrice"
					validators={{
						onSubmit: ({ value }) =>
							problemWith(rentalPricePence, parsePounds(value)),
					}}
				>
					{(field) => (
						<TextField
							field={field}
							label="Rental price (£)"
							inputMode="decimal"
							className="w-28 tabular-nums"
						/>
					)}
				</form.Field>
				<form.Field
					name="loanPeriod"
					validators={{
						onSubmit: ({ value }) =>
							problemWith(loanPeriodDays, parseLoanPeriod(value)),
					}}
				>
					{(field) => (
						<TextField
							field={field}
							label="Loan period (days)"
							inputMode="numeric"
							className="w-28 tabular-nums"
						/>
					)}
				</form.Field>
				<form.Field
					name="overdueRate"
					validators={{
						onSubmit: ({ value }) =>
							problemWith(overdueRatePence, parsePounds(value)),
					}}
				>
					{(field) => (
						<TextField
							field={field}
							label="Overdue rate (£ a day)"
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
				<form.Subscribe selector={(state) => state.isSubmitting}>
					{(isSubmitting) => (
						<Button type="submit" disabled={isSubmitting}>
							Save terms
						</Button>
					)}
				</form.Subscribe>
			</DialogFooter>
		</form>
	);
}
