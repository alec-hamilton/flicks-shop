import { type AnyFieldApi, useForm } from "@tanstack/react-form";
import { ArrowDownIcon, ArrowUpIcon, XIcon } from "lucide-react";
import { type ComponentProps, type ReactNode, useState } from "react";
import { problemWith, TextField } from "#/components/textField";
import { type ShownMatch, TmdbLookup } from "#/components/tmdbLookup";
import { Button } from "#/components/ui/button";
import { Label } from "#/components/ui/label";
import { useStaffFn } from "#/components/useStaffFn";
import { choiceName, formatStars } from "#/lib/format";
import {
	mostStars,
	movedCategory,
	parseYearMade,
	titleName,
	titleNumberProblem,
	yearMadeProblem,
} from "#/lib/titleDetails";
import { parseTitleNumber } from "#/lib/titleNumber";
import {
	type Picked,
	type PickedFields,
	pickTmdbCandidate,
} from "#/lib/tmdbMatch";
import { cn } from "#/lib/utils";
import type {
	Choice,
	TitleDetails,
	TitleFormChoices,
} from "#/server/staff/catalogue.server";
import { tmdbPickDetails } from "#/server/staff/titles";

/** The fields picking a TMDB candidate fills in. */
const pickedFields = [
	"name",
	"yearMade",
	"certificationCode",
	"review",
	"mainLanguageCode",
	"countryCode",
] as const satisfies (keyof PickedFields)[];

/** A Title as the Title form saves it: its Title number and its details. */
export type TitleFormTitle = TitleDetails & { titleNumber: number };

type TitleFormProps = {
	/** What the form starts with. */
	title: TitleFormTitle;
	/** The Title's poster, shown with its TMDB match. */
	posterPath: string | null;
	/** What Staff pick the Title's Certification, main Language, Country and Categories from. */
	choices: TitleFormChoices;
	/** Whether the form adds a Title. Only then can Staff change the Title number. */
	adding: boolean;
	/** What the button that saves says. */
	saveLabel: string;
	/** A way out without saving. */
	cancel: ReactNode;
	/** Saves the Title as typed, giving back why it was refused, if it was, for the form to show. */
	onSave: (title: TitleFormTitle) => Promise<string | undefined>;
};

/**
 * The Title form, the website admin's: the Title number when adding, then name, year made, TMDB
 * match, certificate, star rating, main Language, Country, review and Categories in order. Only a
 * name is needed. A choice left blank is saved as none. Picking a TMDB match puts in TMDB's name and
 * year, fills in what else TMDB has that Staff left blank, and offers the rest.
 */
export function TitleForm({
	title,
	posterPath,
	choices,
	adding,
	saveLabel,
	cancel,
	onSave,
}: TitleFormProps) {
	const [refusal, setRefusal] = useState<string | null>(null);
	const [shownMatch, setShownMatch] = useState<ShownMatch | null>(
		title.tmdbMatch
			? { tmdbMatch: title.tmdbMatch, name: null, year: null, posterPath }
			: null,
	);
	const noOffers = {
		certification: null,
		review: null,
		mainLanguage: null,
		country: null,
	};
	const pickDetails = useStaffFn(tmdbPickDetails);
	const [offers, setOffers] = useState<Picked["offers"]>(noOffers);
	const form = useForm({
		defaultValues: {
			titleNumber: String(title.titleNumber),
			name: title.name,
			yearMade: title.yearMade === null ? "" : String(title.yearMade),
			certificationCode: title.certificationCode ?? "",
			rating: title.rating === null ? "" : String(title.rating),
			review: title.review,
			mainLanguageCode: title.mainLanguageCode ?? "",
			countryCode: title.countryCode ?? "",
			categoryCodes: title.categoryCodes,
			tmdbMatch: title.tmdbMatch,
		},
		onSubmit: async ({ value }) => {
			setRefusal(null);
			const titleNumber = adding
				? parseTitleNumber(value.titleNumber)
				: title.titleNumber;
			const yearMade = parseYearMade(value.yearMade);
			if (titleNumber !== null && yearMade !== undefined) {
				setRefusal(
					(await onSave({
						titleNumber,
						name: value.name,
						yearMade,
						certificationCode: value.certificationCode || null,
						rating: value.rating === "" ? null : Number(value.rating),
						review: value.review,
						mainLanguageCode: value.mainLanguageCode || null,
						countryCode: value.countryCode || null,
						categoryCodes: value.categoryCodes,
						tmdbMatch: value.tmdbMatch,
					})) ?? null,
				);
			}
		},
	});

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				void form.handleSubmit();
			}}
			className="max-w-xl space-y-4"
		>
			{adding ? (
				<form.Field
					name="titleNumber"
					validators={{
						onSubmit: ({ value }) =>
							parseTitleNumber(value) === null ? titleNumberProblem : undefined,
					}}
				>
					{(field) => (
						<TextField
							field={field}
							label="Title number"
							hint="Suggested: the number after the newest film's. Give an older film an unused number below 20000."
							inputMode="numeric"
							className="w-40 font-mono"
						/>
					)}
				</form.Field>
			) : null}
			<form.Field
				name="name"
				validators={{
					onSubmit: ({ value }) => problemWith(titleName, value),
				}}
			>
				{(field) => <TextField field={field} label="Name" required />}
			</form.Field>
			<form.Field
				name="yearMade"
				validators={{
					onSubmit: ({ value }) =>
						parseYearMade(value) === undefined ? yearMadeProblem : undefined,
				}}
			>
				{(field) => (
					<TextField
						field={field}
						label="Year made"
						inputMode="numeric"
						className="w-24"
					/>
				)}
			</form.Field>
			<TmdbLookup
				shown={shownMatch}
				searchFor={() => {
					const name = form.getFieldValue("name").trim();
					const yearMade = parseYearMade(form.getFieldValue("yearMade"));
					if (name === "") {
						return { why: "Type the Title's name to look it up." };
					}
					return yearMade === undefined
						? { why: yearMadeProblem }
						: { name, yearMade };
				}}
				onPick={async (candidate) => {
					// Picked without them if TMDB doesn't answer: the rest is in hand.
					const details = await pickDetails({
						data: { tmdbMatch: candidate.tmdbMatch },
					}).catch(() => undefined);
					const picked = pickTmdbCandidate(
						Object.fromEntries(
							pickedFields.map((name) => [name, form.getFieldValue(name)]),
						) as PickedFields,
						candidate,
						details?.answered
							? details
							: { certification: null, country: null },
					);
					form.setFieldValue("tmdbMatch", picked.tmdbMatch);
					for (const name of pickedFields) {
						form.setFieldValue(name, picked[name]);
					}
					setOffers(picked.offers);
					setShownMatch(candidate);
				}}
				onRemove={() => {
					form.setFieldValue("tmdbMatch", null);
					setOffers(noOffers);
					setShownMatch(null);
				}}
			/>
			<div className="flex flex-wrap gap-6">
				<form.Field name="certificationCode">
					{(field) => (
						<ChoiceField
							field={field}
							label="Certificate"
							none="None"
							choices={choices.certifications}
						/>
					)}
				</form.Field>
				<form.Field name="rating">
					{(field) => (
						<ChoiceField
							field={field}
							label="Star rating"
							none="No rating"
							choices={Array.from({ length: mostStars }, (_, index) => ({
								code: String(index + 1),
								description: formatStars(index + 1),
							}))}
						/>
					)}
				</form.Field>
				<form.Field name="mainLanguageCode">
					{(field) => (
						<ChoiceField
							field={field}
							label="Main Language"
							none="None"
							choices={choices.languages}
						/>
					)}
				</form.Field>
				<form.Field name="countryCode">
					{(field) => (
						<ChoiceField
							field={field}
							label="Country"
							none="None"
							choices={choices.countries}
						/>
					)}
				</form.Field>
			</div>
			{offers.certification ? (
				<TmdbOffer
					offer={`TMDB's UK certificate is ${choiceName(offers.certification)}.`}
					use={`Use ${choiceName(offers.certification)}`}
					onUse={() => {
						if (offers.certification) {
							form.setFieldValue(
								"certificationCode",
								offers.certification.code,
							);
						}
						setOffers({ ...offers, certification: null });
					}}
				/>
			) : null}
			{offers.mainLanguage ? (
				<TmdbOffer
					offer={`TMDB's original language is ${choiceName(offers.mainLanguage)}.`}
					use={`Use ${choiceName(offers.mainLanguage)}`}
					onUse={() => {
						if (offers.mainLanguage) {
							form.setFieldValue("mainLanguageCode", offers.mainLanguage.code);
						}
						setOffers({ ...offers, mainLanguage: null });
					}}
				/>
			) : null}
			{offers.country ? (
				<TmdbOffer
					offer={`TMDB's country of origin is ${choiceName(offers.country)}.`}
					use={`Use ${choiceName(offers.country)}`}
					onUse={() => {
						if (offers.country) {
							form.setFieldValue("countryCode", offers.country.code);
						}
						setOffers({ ...offers, country: null });
					}}
				/>
			) : null}
			<form.Field name="review">
				{(field) => <TextField field={field} label="Review" lines={8} />}
			</form.Field>
			{offers.review ? (
				<TmdbOffer
					offer={`TMDB's overview: ${offers.review}`}
					use="Use TMDB's overview"
					onUse={() => {
						if (offers.review) {
							form.setFieldValue("review", offers.review);
						}
						setOffers({ ...offers, review: null });
					}}
				/>
			) : null}
			<form.Field name="categoryCodes">
				{(field) => (
					<CategoriesField
						codes={field.state.value}
						choices={choices.categories}
						onChange={(codes) => field.handleChange(codes)}
					/>
				)}
			</form.Field>
			{refusal ? (
				<p role="alert" className="text-sm text-destructive">
					{refusal}
				</p>
			) : null}
			<div className="flex items-center gap-4">
				<form.Subscribe selector={(state) => state.isSubmitting}>
					{(isSubmitting) => (
						<Button type="submit" disabled={isSubmitting}>
							{saveLabel}
						</Button>
					)}
				</form.Subscribe>
				{cancel}
			</div>
		</form>
	);
}

/** What TMDB has in place of what Staff kept on the form, for them to take instead. */
function TmdbOffer({
	offer,
	use,
	onUse,
}: {
	offer: string;
	/** What the button that takes it says. */
	use: string;
	onUse: () => void;
}) {
	return (
		<div className="space-y-2 rounded-md bg-muted p-3 text-sm">
			<p className="whitespace-pre-line">{offer}</p>
			<Button type="button" variant="outline" size="sm" onClick={onUse}>
				{use}
			</Button>
		</div>
	);
}

/** The Categories a Title is in, in order, which Staff add to, reorder and remove from. */
function CategoriesField({
	codes,
	choices,
	onChange,
}: {
	codes: string[];
	choices: Choice[];
	onChange: (codes: string[]) => void;
}) {
	const byCode = new Map(choices.map((choice) => [choice.code, choice]));
	const name = (code: string) => {
		const choice = byCode.get(code);
		return choice ? choiceName(choice) : code;
	};

	return (
		<fieldset className="space-y-2">
			<legend className="text-sm leading-none font-medium">Categories</legend>
			{codes.length === 0 ? (
				<p className="text-sm text-muted-foreground">In no Categories.</p>
			) : (
				<ol className="space-y-1">
					{codes.map((code, index) => (
						<li key={code} className="flex items-center gap-2">
							<span className="w-6 text-right text-sm text-muted-foreground tabular-nums">
								{index + 1}.
							</span>
							<span className="flex-1">{name(code)}</span>
							<Button
								type="button"
								variant="ghost"
								size="icon-sm"
								aria-label={`Move ${name(code)} up`}
								disabled={index === 0}
								onClick={() => onChange(movedCategory(codes, code, -1))}
							>
								<ArrowUpIcon />
							</Button>
							<Button
								type="button"
								variant="ghost"
								size="icon-sm"
								aria-label={`Move ${name(code)} down`}
								disabled={index === codes.length - 1}
								onClick={() => onChange(movedCategory(codes, code, 1))}
							>
								<ArrowDownIcon />
							</Button>
							<Button
								type="button"
								variant="ghost"
								size="icon-sm"
								aria-label={`Remove ${name(code)}`}
								onClick={() =>
									onChange(codes.filter((other) => other !== code))
								}
							>
								<XIcon />
							</Button>
						</li>
					))}
				</ol>
			)}
			<NativeSelect
				aria-label="Add a Category"
				value=""
				onChange={(event) => {
					if (event.target.value !== "") {
						onChange([...codes, event.target.value]);
					}
				}}
			>
				<option value="">Add a Category…</option>
				{choices
					.filter((choice) => !codes.includes(choice.code))
					.map((choice) => (
						<option key={choice.code} value={choice.code}>
							{choiceName(choice)}
						</option>
					))}
			</NativeSelect>
		</fieldset>
	);
}

/** A labelled choice for one of the form's fields, with a blank choice for none. */
function ChoiceField({
	field,
	label,
	none,
	choices,
}: {
	field: AnyFieldApi;
	label: string;
	/** What the blank choice says. */
	none: string;
	choices: Choice[];
}) {
	return (
		<div className="space-y-2">
			<Label htmlFor={field.name}>{label}</Label>
			<NativeSelect
				id={field.name}
				name={field.name}
				value={field.state.value}
				onBlur={field.handleBlur}
				onChange={(event) => field.handleChange(event.target.value)}
			>
				<option value="">{none}</option>
				{choices.map((choice) => (
					<option key={choice.code} value={choice.code}>
						{choiceName(choice)}
					</option>
				))}
			</NativeSelect>
		</div>
	);
}

/**
 * The browser's own drop-down, styled as the form's text boxes are. Not Radix's, so Staff can
 * type to jump through hundreds of Categories.
 */
function NativeSelect({ className, ...props }: ComponentProps<"select">) {
	return (
		<select
			className={cn(
				"block h-9 rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-xs outline-none md:text-sm dark:bg-input/30",
				"focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
				className,
			)}
			{...props}
		/>
	);
}
