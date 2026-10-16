import { useForm } from "@tanstack/react-form";
import { Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { AddCopies } from "#/components/addCopies";
import { NativeSelect } from "#/components/nativeSelect";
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
import { Label } from "#/components/ui/label";
import { useStaffFn } from "#/components/useStaffFn";
import {
	choiceName,
	formatDay,
	formatShortDay,
	formatTerms,
	memberName,
} from "#/lib/format";
import { parsePounds, penceAsPounds } from "#/lib/pounds";
import {
	loanPeriodDays,
	overdueRatePence,
	parseLoanPeriod,
	rentalPricePence,
} from "#/lib/releaseTerms";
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
	releases,
	newReleaseChoices,
}: {
	titleNumber: number;
	releases: TitleRelease[];
	newReleaseChoices: NewReleaseChoices;
}) {
	return (
		<section className="space-y-4">
			<div className="flex items-baseline gap-4">
				<h2 className="text-xl font-semibold">Releases</h2>
				<AddRelease titleNumber={titleNumber} choices={newReleaseChoices} />
			</div>
			{releases.length === 0 ? (
				<p className="text-muted-foreground">
					The shop has no Release of it yet.
				</p>
			) : (
				releases.map((release) => (
					<Release
						key={release.format.code}
						titleNumber={titleNumber}
						release={release}
					/>
				))
			)}
		</section>
	);
}

/** One Release: its Format, its terms and its Copies, which Staff add to, or remove it if it has none. */
function Release({
	titleNumber,
	release,
}: {
	titleNumber: number;
	release: TitleRelease;
}) {
	const anyOut = release.copies.some((copy) => copy.out !== null);
	return (
		<div className="space-y-2 rounded-md border p-4">
			<div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
				<h3 className="text-lg font-semibold">{choiceName(release.format)}</h3>
				<p>{formatTerms(release.terms)}</p>
				<EditTerms titleNumber={titleNumber} release={release} />
				<AddCopies titleNumber={titleNumber} release={release} />
				{release.copies.length === 0 ? (
					<RemoveRelease titleNumber={titleNumber} release={release} />
				) : null}
			</div>
			{release.copies.length === 0 ? (
				<p className="text-muted-foreground">No Copies.</p>
			) : (
				<table className="w-full text-left [&_td]:py-1.5 [&_td]:pr-4 [&_td]:align-top [&_tbody_tr]:border-t">
					<thead className="text-sm text-muted-foreground">
						<tr>
							<th className="py-1 pr-4 font-medium">Copy label</th>
							<th className="py-1 pr-4 font-medium">State</th>
							<th className="py-1 pr-4 font-medium">Bought</th>
							<th className="py-1 pr-4 font-medium">Screen ratio</th>
							{anyOut ? (
								<>
									<th className="py-1 pr-4 font-medium">With</th>
									<th className="py-1 font-medium">Due back</th>
								</>
							) : null}
						</tr>
					</thead>
					<tbody>
						{release.copies.map((copy) => (
							<CopyRow key={copy.copyLabel} copy={copy} anyOut={anyOut} />
						))}
					</tbody>
				</table>
			)}
		</div>
	);
}

/**
 * A Copy's row: Out, while it's rented, with who has it and when it's due, or its Copy state, then
 * when it was bought and its screen ratio. Who has it and when it's due only while one of its
 * Release's Copies is Out.
 */
function CopyRow({ copy, anyOut }: { copy: ReleaseCopy; anyOut: boolean }) {
	const { out } = copy;
	return (
		<tr>
			<td className="font-mono">
				<Link
					to="/admin/copies/$copyLabel"
					params={{ copyLabel: copy.copyLabel }}
					className="underline underline-offset-4"
				>
					{copy.copyLabel}
				</Link>
			</td>
			<td>{out ? "Out" : copy.copyState}</td>
			<td className="whitespace-nowrap">
				{copy.boughtDate ? formatShortDay(copy.boughtDate) : null}
			</td>
			<td className="tabular-nums">{copy.screenRatio}</td>
			{anyOut ? (
				<>
					<td>
						{out ? (
							<Link
								to="/admin/members/$memberNumber"
								params={{ memberNumber: String(out.member.memberNumber) }}
								className="underline underline-offset-4"
							>
								{memberName(out.member) || "A Member"} (
								{out.member.memberNumber})
							</Link>
						) : null}
					</td>
					<td className="whitespace-nowrap">
						{out
							? out.dueDate
								? formatDay(out.dueDate)
								: "No due date"
							: null}
					</td>
				</>
			) : null}
		</tr>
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
	titleNumber,
	choices,
}: {
	titleNumber: number;
	choices: NewReleaseChoices;
}) {
	const router = useRouter();
	const add = useStaffFn(addRelease);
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
				<Button type="button" variant="outline" size="sm">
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
						<DialogTitle>Add a Release</DialogTitle>
						<DialogDescription>
							It starts at {formatTerms(choices.terms)}. You can change that
							after.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-2">
						<Label htmlFor="release-format">Format</Label>
						<NativeSelect
							id="release-format"
							autoFocus
							value={formatCode}
							aria-invalid={refusal !== null && formatCode === ""}
							onChange={(event) => {
								setFormatCode(event.target.value);
								setRefusal(null);
							}}
						>
							<option value="">Pick a Format…</option>
							{choices.formats.map((format) => (
								<option key={format.code} value={format.code}>
									{choiceName(format)}
								</option>
							))}
						</NativeSelect>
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
						<Button type="submit" disabled={adding}>
							Add Release
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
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
	const remove = useStaffFn(removeRelease);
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
				<Button type="button" variant="outline" size="sm">
					Remove Release…
				</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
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
	titleNumber,
	release,
}: {
	titleNumber: number;
	release: TitleRelease;
}) {
	const [open, setOpen] = useState(false);
	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<Button type="button" variant="outline" size="sm">
					Edit terms…
				</Button>
			</DialogTrigger>
			<DialogContent>
				<TermsForm
					titleNumber={titleNumber}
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
	titleNumber,
	release,
	onSaved,
}: {
	titleNumber: number;
	release: TitleRelease;
	onSaved: () => void;
}) {
	const router = useRouter();
	const update = useStaffFn(updateReleaseTerms);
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
				<DialogTitle>{choiceName(release.format)} terms</DialogTitle>
				<DialogDescription>
					What it rents for from now. Rentals already Out keep the terms they
					went out with.
				</DialogDescription>
			</DialogHeader>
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
