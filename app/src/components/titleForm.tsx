import { useForm } from "@tanstack/react-form";
import { type ReactNode, useState } from "react";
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
import { useStaffFn } from "#/components/useStaffFn";
import { choiceName, formatStars } from "#/lib/format";
import {
	categoryIds,
	certificationCode,
	countryCodes,
	mainLanguageCode,
	mostStars,
	parseYearMade,
	review,
	starRating,
	type TitleDetails,
	titleDetails,
	titleName,
	titleNumberProblem,
	yearMade,
	yearMadeProblem,
} from "#/lib/titleDetails";
import { parseTitleNumber } from "#/lib/titleNumber";
import {
	type Picked,
	type PickedFields,
	pickTmdbCandidate,
} from "#/lib/tmdbMatch";
import { cn } from "#/lib/utils";
import type { TitleFormChoices } from "#/server/staff/catalogue.server";
import { tmdbPickDetails } from "#/server/staff/titles";
import {
	CategoriesField,
	CountriesField,
	OneClickField,
	SelectField,
} from "./titleForm/fields";
import { Poster, TmdbOffer } from "./titleForm/tmdb";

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

/**
 * A Title as the Title form starts with it: a new one with no year made, Certificate, Star rating
 * or main Language yet, or an imported one with any of those it was imported without, for Staff
 * to fill in before it saves.
 */
export type TitleFormStart = Omit<
	TitleFormTitle,
	"yearMade" | "certificationCode" | "rating" | "mainLanguageCode"
> & {
	yearMade: number | null;
	certificationCode: string | null;
	rating: number | null;
	mainLanguageCode: string | null;
};

type TitleFormProps = {
	/** What the form starts with. */
	title: TitleFormStart;
	/** The Title's poster, shown with its TMDB match. */
	posterPath: string | null;
	/** What Staff pick the Title's Certificate, main Language, Categories and Countries from. */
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
 * look up on TMDB to pick the Title's TMDB match. Then the details to check, beside the match's
 * poster: the Title number when adding, main Language and Countries in a row, then Certificate,
 * Star rating, Review and Categories in order. Every detail but the TMDB match is needed
 * (`#/lib/titleDetails`): Save shows what's missing or wrong under each field.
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
			// Each field is checked already, so this only gives the details their types.
			const details = titleDetails.safeParse({
				...value,
				yearMade: parseYearMade(value.yearMade),
				rating: starsPicked(value.rating),
			});
			if (titleNumber !== null && details.success) {
				setRefusal((await onSave({ titleNumber, ...details.data })) ?? null);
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
								{(field) => <TextField field={field} label="Name" required />}
							</form.Field>
						}
						yearMade={
							<form.Field
								name="yearMade"
								validators={{
									onSubmit: ({ value }) => {
										const year = parseYearMade(value);
										return year === undefined
											? yearMadeProblem
											: problemWith(yearMade, year);
									},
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
				</CardContent>
			</Card>

			<Card>
				<CardHeader className="border-b">
					<CardTitle className="text-lg">
						<h2>2. Check the details</h2>
					</CardTitle>
				</CardHeader>
				<CardContent className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_220px]">
					<div className="flex min-w-0 flex-col gap-5">
						<div
							className={cn(
								"grid items-start gap-4",
								adding ? "sm:grid-cols-3" : "sm:grid-cols-2",
							)}
						>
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
							<form.Field
								name="mainLanguageCode"
								validators={{
									onSubmit: ({ value }) => problemWith(mainLanguageCode, value),
								}}
							>
								{(field) => (
									<SelectField
										field={field}
										label="Main Language"
										choices={choices.languages}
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
						<form.Field
							name="certificationCode"
							validators={{
								onSubmit: ({ value }) => problemWith(certificationCode, value),
							}}
						>
							{(field) => (
								<OneClickField
									field={field}
									legend="Certificate"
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
						<form.Field
							name="rating"
							validators={{
								onSubmit: ({ value }) =>
									problemWith(starRating, starsPicked(value)),
							}}
						>
							{(field) => (
								<OneClickField
									field={field}
									legend="Star rating"
									choices={Array.from({ length: mostStars }, (_, index) => ({
										value: String(index + 1),
										label: <Stars stars={index + 1} />,
										name: formatStars(index + 1),
									}))}
								/>
							)}
						</form.Field>
						<form.Field
							name="review"
							validators={{
								onSubmit: ({ value }) => problemWith(review, value),
							}}
						>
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
						<form.Field
							name="categoryIds"
							validators={{
								onSubmit: ({ value }) => problemWith(categoryIds, value),
							}}
						>
							{(field) => (
								<CategoriesField field={field} choices={choices.categories} />
							)}
						</form.Field>
					</div>
					<aside className="hidden lg:block">
						<Poster path={shownMatch?.posterPath ?? null} />
					</aside>
				</CardContent>
			</Card>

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

/** The Star rating picked on the form, or null if none is. */
function starsPicked(value: string): number | null {
	return value === "" ? null : Number(value);
}
