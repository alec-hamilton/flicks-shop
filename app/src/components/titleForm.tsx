import { type AnyFieldApi, useForm } from "@tanstack/react-form";
import { type ReactNode, useState } from "react";
import { CategoriesSelect } from "#/components/categoriesSelect";
import { Stars } from "#/components/stars";
import { problemWith, TextField } from "#/components/textField";
import {
	type ShownMatch,
	TmdbLookup,
	useTmdbLookup,
} from "#/components/tmdbLookup";
import { Alert, AlertDescription } from "#/components/ui/alert";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card";
import {
	Field,
	FieldError,
	FieldLabel,
	FieldLegend,
	FieldSet,
} from "#/components/ui/field";
import { CloseGlyph } from "#/components/ui/glyphs";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import { useStaffFn } from "#/components/useStaffFn";
import { choiceName, formatStars } from "#/lib/format";
import { sortTitle } from "#/lib/sortTitle";
import {
	countryCodes,
	mostStars,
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
	tmdbPosterUrl,
} from "#/lib/tmdbMatch";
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
	"countryCodes",
] as const satisfies (keyof PickedFields)[];

/** A Title as the Title form saves it: its Title number and its details. */
export type TitleFormTitle = TitleDetails & { titleNumber: number };

type TitleFormProps = {
	/** What the form starts with. */
	title: TitleFormTitle;
	/** The Title's poster, shown with its TMDB match. */
	posterPath: string | null;
	/** What Staff pick the Title's Certification, main Language, Categories and Countries from. */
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
 * The Title form, the website admin's, in two steps. First the name and year made, which Staff
 * look up on TMDB to pick the Title's TMDB match. Then the details to check: the Title number when
 * adding, main Language, certificate, star rating, review, Categories in order and Countries, beside
 * the match's poster. Only a name and a Country are needed. A choice left blank is saved as none.
 * Picking a TMDB match puts in TMDB's name and year, fills in what else TMDB has that Staff left
 * blank, and offers the rest, but for Countries Staff have chosen.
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
	const noOffers = { certification: null, review: null, mainLanguage: null };
	const pickDetails = useStaffFn(tmdbPickDetails);
	const [offers, setOffers] = useState<Picked["offers"]>(noOffers);
	const lookup = useTmdbLookup();
	const form = useForm({
		defaultValues: {
			titleNumber: String(title.titleNumber),
			name: title.name,
			yearMade: title.yearMade === null ? "" : String(title.yearMade),
			certificationCode: title.certificationCode ?? "",
			rating: title.rating === null ? "" : String(title.rating),
			review: title.review,
			mainLanguageCode: title.mainLanguageCode ?? "",
			categoryIds: title.categoryIds,
			countryCodes: title.countryCodes,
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
						categoryIds: value.categoryIds,
						countryCodes: value.countryCodes,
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
			className="space-y-6"
		>
			<Card>
				<CardHeader className="border-b">
					<CardTitle className="text-lg">
						<h2>1. Look it up on TMDB</h2>
					</CardTitle>
				</CardHeader>
				<CardContent>
					<TmdbLookup
						lookup={lookup}
						name={
							<form.Field
								name="name"
								validators={{
									onSubmit: ({ value }) => problemWith(titleName, value),
								}}
								listeners={{ onChange: lookup.end }}
							>
								{(field) => (
									<TextField
										field={field}
										label="Name"
										hint={sortsAs(field.state.value)}
										required
									/>
								)}
							</form.Field>
						}
						yearMade={
							<form.Field
								name="yearMade"
								validators={{
									onSubmit: ({ value }) =>
										parseYearMade(value) === undefined
											? yearMadeProblem
											: undefined,
								}}
								listeners={{ onChange: lookup.end }}
							>
								{(field) => (
									<TextField
										field={field}
										label="Year made"
										inputMode="numeric"
									/>
								)}
							</form.Field>
						}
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
									: { certification: null, countries: [] },
							);
							form.setFieldValue("tmdbMatch", picked.tmdbMatch);
							for (const name of pickedFields) {
								// Without the listeners, so what the lookup found stays, marked picked.
								form.setFieldValue(name, picked[name], {
									dontRunListeners: true,
								});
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
				</CardContent>
			</Card>

			<section
				aria-labelledby="check-the-details"
				className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_300px]"
			>
				<div className="flex min-w-0 flex-col gap-5">
					<h2 id="check-the-details" className="text-lg font-semibold">
						2. Check the details
					</h2>
					<div className="grid gap-4 sm:grid-cols-2">
						{adding ? (
							<form.Field
								name="titleNumber"
								validators={{
									onSubmit: ({ value }) =>
										parseTitleNumber(value) === null
											? titleNumberProblem
											: undefined,
								}}
							>
								{(field) => (
									<TextField
										field={field}
										label="Title number"
										hint="Next in the new-film run. Any unused number works, such as one below 20000 to fill a gap in the back catalogue."
										inputMode="numeric"
									/>
								)}
							</form.Field>
						) : null}
						<form.Field name="mainLanguageCode">
							{(field) => (
								<SelectField
									field={field}
									label="Main Language"
									none="None"
									choices={choices.languages}
								/>
							)}
						</form.Field>
					</div>
					{offers.mainLanguage ? (
						<TmdbOffer
							offer={`TMDB's original language is ${choiceName(offers.mainLanguage)}.`}
							use={`Use ${choiceName(offers.mainLanguage)}`}
							onUse={() => {
								if (offers.mainLanguage) {
									form.setFieldValue(
										"mainLanguageCode",
										offers.mainLanguage.code,
									);
								}
								setOffers({ ...offers, mainLanguage: null });
							}}
						/>
					) : null}
					<form.Field name="certificationCode">
						{(field) => (
							<OneClickField
								field={field}
								legend="Certificate"
								none="None"
								choices={choices.certifications.map((choice) => ({
									value: choice.code,
									label: choiceName(choice),
								}))}
							/>
						)}
					</form.Field>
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
					<form.Field name="rating">
						{(field) => (
							<OneClickField
								field={field}
								legend="Star rating"
								none="No rating"
								choices={Array.from({ length: mostStars }, (_, index) => ({
									value: String(index + 1),
									label: <Stars stars={index + 1} />,
									name: formatStars(index + 1),
								}))}
							/>
						)}
					</form.Field>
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
					<form.Field name="categoryIds">
						{(field) => (
							<CategoriesSelect
								ids={field.state.value}
								choices={choices.categories}
								onChange={(ids) => field.handleChange(ids)}
							/>
						)}
					</form.Field>
					<form.Field
						name="countryCodes"
						validators={{
							onSubmit: ({ value }) => problemWith(countryCodes, value),
						}}
					>
						{(field) => (
							<CountriesField field={field} choices={choices.countries} />
						)}
					</form.Field>
				</div>
				<aside className="hidden lg:block">
					<Poster path={shownMatch?.posterPath ?? null} />
				</aside>
			</section>

			{refusal ? (
				<Alert variant="destructive">
					<AlertDescription>{refusal}</AlertDescription>
				</Alert>
			) : null}
			<div className="flex flex-wrap items-center gap-2 border-t pt-4">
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

/**
 * The hint under the name when lists sort it as something else: how they sort it, and why.
 * Nothing for a name they sort as typed.
 */
function sortsAs(name: string): string | undefined {
	const typed = name.trim();
	const sorted = sortTitle(typed);
	return sorted === typed
		? undefined
		: `Sorts as “${sorted}”. A leading The, A, Le… moves to the end.`;
}

/** The TMDB match's poster, large, or a blank in its place where there's none. */
function Poster({ path }: { path: string | null }) {
	return path ? (
		<img
			src={tmdbPosterUrl(path, 342)}
			alt=""
			width={185}
			height={278}
			className="aspect-[2/3] h-auto w-full max-w-[220px] border object-cover"
		/>
	) : (
		<div className="flex aspect-[2/3] w-full max-w-[220px] items-center justify-center bevel-status">
			Poster from TMDB
		</div>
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
		<Alert role="status">
			<AlertDescription className="gap-2">
				<p className="whitespace-pre-line">{offer}</p>
				<Button type="button" variant="outline" size="sm" onClick={onUse}>
					{use}
				</Button>
			</AlertDescription>
		</Alert>
	);
}

/**
 * The Countries a Title was made in, in no order, so listed by name, which Staff add to and remove
 * from. Every Title needs at least one.
 */
function CountriesField({
	field,
	choices,
}: {
	field: AnyFieldApi;
	/** By name. */
	choices: Choice[];
}) {
	const codes: string[] = field.state.value;
	const errors: string[] = field.state.meta.errors;
	const onChange = (codes: string[]) => field.handleChange(codes);
	const chosen = choices.filter((choice) => codes.includes(choice.code));

	return (
		<FieldSet
			className="min-w-0 gap-3"
			aria-invalid={errors.length > 0}
			aria-describedby={errors.length > 0 ? `${field.name}-errors` : undefined}
		>
			<FieldLegend variant="label">Countries</FieldLegend>
			{chosen.length === 0 ? (
				<p className="text-sm text-muted-foreground">Made in no Country.</p>
			) : (
				<ul className="space-y-1">
					{chosen.map((choice) => (
						<li key={choice.code} className="flex items-center gap-2">
							<span className="flex-1">{choiceName(choice)}</span>
							<Button
								type="button"
								variant="ghost"
								size="icon-sm"
								aria-label={`Remove ${choiceName(choice)}`}
								onClick={() =>
									onChange(codes.filter((other) => other !== choice.code))
								}
							>
								<CloseGlyph scale={1} />
							</Button>
						</li>
					))}
				</ul>
			)}
			<AddChoice
				label="Add a Country"
				choices={choices.map((choice) => ({
					key: choice.code,
					name: choiceName(choice),
				}))}
				chosen={codes}
				onAdd={(code) => onChange([...codes, code])}
			/>
			<FieldError
				id={`${field.name}-errors`}
				errors={errors.map((message) => ({ message }))}
			/>
		</FieldSet>
	);
}

/** A drop-down that adds one of the choices not yet chosen, as `label` says. */
function AddChoice<Key extends string | number>({
	label,
	choices,
	chosen,
	onAdd,
}: {
	label: string;
	/** Each by its key, with its name as Staff read it. */
	choices: { key: Key; name: string }[];
	/** The keys of those chosen already. */
	chosen: Key[];
	onAdd: (key: Key) => void;
}) {
	return (
		// Never holding a value, so it shows what it's for again once a choice is added.
		<Select
			value=""
			onValueChange={(value) => {
				const choice = choices.find((choice) => String(choice.key) === value);
				if (choice) {
					onAdd(choice.key);
				}
			}}
		>
			<SelectTrigger aria-label={label} className="w-72">
				<SelectValue placeholder={`${label}…`} />
			</SelectTrigger>
			<SelectContent>
				{choices
					.filter((choice) => !chosen.includes(choice.key))
					.map((choice) => (
						<SelectItem key={choice.key} value={String(choice.key)}>
							{choice.name}
						</SelectItem>
					))}
			</SelectContent>
		</Select>
	);
}

/** A labelled drop-down for one of the form's fields, with a blank choice for none. */
function SelectField({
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
		<Field>
			<FieldLabel htmlFor={field.name}>{label}</FieldLabel>
			<Select
				name={field.name}
				value={field.state.value === "" ? noneChoice : field.state.value}
				onValueChange={(value) =>
					field.handleChange(value === noneChoice ? "" : value)
				}
			>
				<SelectTrigger id={field.name} onBlur={field.handleBlur}>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					<SelectItem value={noneChoice}>{none}</SelectItem>
					{choices.map((choice) => (
						<SelectItem key={choice.code} value={choice.code}>
							{choiceName(choice)}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</Field>
	);
}

/** The choice for none in a drop-down or the one-click choices, as Radix takes "" for nothing picked. */
const noneChoice = "none";

/**
 * A short choice for one of the form's fields, such as a certificate, picked with one click, with
 * a choice for none first: the field holds "" for none. Clicking the picked one again keeps it
 * picked, so only the choice for none clears it.
 */
function OneClickField({
	field,
	legend,
	none,
	choices,
}: {
	field: AnyFieldApi;
	legend: string;
	/** What the choice for none says. */
	none: string;
	/** Each with its name for screen readers where its label doesn't say it, as stars don't. */
	choices: { value: string; label: ReactNode; name?: string }[];
}) {
	const legendId = `${field.name}-legend`;
	const value: string = field.state.value;
	return (
		<FieldSet>
			<FieldLegend id={legendId} variant="label">
				{legend}
			</FieldLegend>
			<ToggleGroup
				type="single"
				variant="outline"
				spacing={1.5}
				className="flex-wrap"
				aria-labelledby={legendId}
				value={value === "" ? noneChoice : value}
				onValueChange={(next) => {
					if (next) {
						field.handleChange(next === noneChoice ? "" : next);
					}
				}}
			>
				<ToggleGroupItem value={noneChoice}>{none}</ToggleGroupItem>
				{choices.map((choice) => (
					<ToggleGroupItem
						key={choice.value}
						value={choice.value}
						aria-label={choice.name}
					>
						{choice.label}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
		</FieldSet>
	);
}
