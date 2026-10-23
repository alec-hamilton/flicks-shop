import { useForm } from "@tanstack/react-form";
import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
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
import { choiceName } from "#/admin/lib/format";
import { parsePounds, penceAsPounds } from "#/admin/lib/pounds";
import {
	loanPeriodDays,
	overdueRatePence,
	parseLoanPeriod,
	rentalPricePence,
} from "#/admin/lib/releaseTerms";
import { updateReleaseTerms } from "#/admin/server/staff/releases";
import type { TitleRelease } from "#/admin/server/staff/releases.server";
import type { ReleasesTitle } from "./releasesTitle";

/** Changing a Release's terms, in a dialog. */
export function EditTerms({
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
