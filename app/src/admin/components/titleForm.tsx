import { useForm } from "@tanstack/react-form";
import { type ReactNode, useState } from "react";
import { Stars } from "#/admin/components/stars";
import { problemWith, TextField } from "#/admin/components/textField";
import { TmdbLookup, useTmdbLookup } from "#/admin/components/tmdbLookup";
import { Alert, AlertDescription } from "#/admin/components/ui/alert";
import { Button } from "#/admin/components/ui/button";
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "#/admin/components/ui/card";
import { choiceName, formatStars } from "#/admin/lib/format";
import {
	alternativeSpellingsOnOneLine,
	categoryIds,
	certificationCode,
	countryCodes,
	mainLanguageCode,
	mostStars,
	parseRunningTime,
	parseYearMade,
	review,
	runningTimeMinutes,
	runningTimeProblem,
	starRating,
	type TitleDetails,
	titleDetails,
	titleName,
	titleNumberProblem,
	yearMade,
	yearMadeProblem,
} from "#/admin/lib/titleDetails";
import type {
	SuggestedTitleNumbers,
	TitleFormChoices,
} from "#/admin/server/staff/catalogue.server";
import { parseTitleNumber } from "#/shared/titleNumber";
import {
	CategoriesField,
	CountriesField,
	OneClickField,
	SelectField,
} from "./titleForm/fields";
import { Poster, TmdbOffer, useTmdbMatch } from "./titleForm/tmdb";

/** A Title as the Title form saves it: its Title number and its details. */
export type TitleFormTitle = TitleDetails & { titleNumber: number };

/**
 * A Title as the Title form starts with it: one being added, with no Title number, year made,
 * Certificate, Star rating, running time or main Language yet, or an imported one with any of
 * those but its Title number it was imported without, for Staff to fill in before it saves.
 */
export type TitleFormStart = Omit<
	TitleFormTitle,
	| "titleNumber"
	| "yearMade"
	| "certificationCode"
	| "rating"
	| "runningTimeMinutes"
	| "mainLanguageCode"
> & {
	titleNumber: number | null;
	yearMade: number | null;
	certificationCode: string | null;
	rating: number | null;
	runningTimeMinutes: number | null;
	mainLanguageCode: string | null;
};

type TitleFormProps = {
	/** What the form starts with. */
	title: TitleFormStart;
	/** The Title's poster, shown with its TMDB match. */
	posterPath: string | null;
	/** What Staff pick the Title's Certificate, main Language, Categories and Countries from. */
	choices: TitleFormChoices;
	/**
	 * When the form adds a Title, the Title numbers it offers, one for a new Title and one for an
	 * older Title. Null when it changes one: only when adding can Staff change the Title number.
	 */
	suggestedTitleNumbers: SuggestedTitleNumbers | null;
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
 * poster: the Title number when adding, which Staff type or take a suggestion for, then the
 * alternative title and alternative spellings in a row, which the lookup neither searches for nor
 * fills in, then main Language and Countries in a row, then Certificate, Star rating, running time,
 * Review and Categories in order. Every detail but the alternative title, the alternative spellings
 * and the TMDB match is needed (`#/admin/lib/titleDetails`): Save shows what's missing or wrong
 * under each field.
 * Picking a TMDB match puts in TMDB's name and year, fills in what else TMDB has that Staff left
 * blank, and offers the rest, but for Countries Staff have chosen.
 */
export function TitleForm({
	title,
	posterPath,
	choices,
	suggestedTitleNumbers,
	saveLabel,
	cancel,
	onSave,
}: TitleFormProps) {
	const [refusal, setRefusal] = useState<string | null>(null);
	const lookup = useTmdbLookup();
	const form = useForm({
		defaultValues: {
			titleNumber: title.titleNumber === null ? "" : String(title.titleNumber),
			name: title.name,
			alternativeTitle: title.alternativeTitle ?? "",
			alternativeSpellings: alternativeSpellingsOnOneLine(
				title.alternativeSpellings ?? "",
			),
			yearMade: title.yearMade === null ? "" : String(title.yearMade),
			certificationCode: title.certificationCode ?? "",
			rating: title.rating === null ? "" : String(title.rating),
			review: title.review,
			runningTimeMinutes:
				title.runningTimeMinutes === null
					? ""
					: String(title.runningTimeMinutes),
			mainLanguageCode: title.mainLanguageCode ?? "",
			categoryIds: title.categoryIds,
			countryCodes: title.countryCodes,
			tmdbMatch: title.tmdbMatch,
		},
		onSubmit: async ({ value }) => {
			setRefusal(null);
			const titleNumber = suggestedTitleNumbers
				? parseTitleNumber(value.titleNumber)
				: title.titleNumber;
			// Each field is checked already, so this only gives the details their types.
			const details = titleDetails.safeParse({
				...value,
				yearMade: parseYearMade(value.yearMade),
				rating: starsPicked(value.rating),
				runningTimeMinutes: parseRunningTime(value.runningTimeMinutes),
			});
			if (titleNumber !== null && details.success) {
				setRefusal((await onSave({ titleNumber, ...details.data })) ?? null);
			}
		},
	});
	const match = useTmdbMatch(form, title.tmdbMatch, posterPath);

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
						yearMade={(lookUpButton) => (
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
										className="w-28"
										aside={lookUpButton}
									/>
								)}
							</form.Field>
						)}
						shown={match.shown}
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
						onPick={match.pick}
						onRemove={match.remove}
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
						{suggestedTitleNumbers ? (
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
										required
										inputMode="numeric"
										className="w-28 tabular-nums"
										aside={
											<TitleNumberSuggestions
												suggested={suggestedTitleNumbers}
												onTake={(titleNumber) =>
													field.handleChange(String(titleNumber))
												}
											/>
										}
									/>
								)}
							</form.Field>
						) : null}
						<div className="grid items-start gap-4 sm:grid-cols-2">
							<form.Field name="alternativeTitle">
								{(field) => (
									<TextField
										field={field}
										label="Alternative title"
										hint="Its name in its original language, or in another country."
									/>
								)}
							</form.Field>
							<form.Field name="alternativeSpellings">
								{(field) => (
									<TextField
										field={field}
										label="Alternative spellings"
										hint="Other ways of writing its name, misspellings among them, separated by commas. Searches find it by any of them, but the website never shows them."
									/>
								)}
							</form.Field>
						</div>
						<div className="grid items-start gap-4 sm:grid-cols-2">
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
						{match.offers.mainLanguage ? (
							<TmdbOffer
								offer={`TMDB's original language is ${choiceName(match.offers.mainLanguage)}.`}
								use={`Use ${choiceName(match.offers.mainLanguage)}`}
								onUse={() => match.take("mainLanguage")}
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
						{match.offers.certification ? (
							<TmdbOffer
								offer={`TMDB's UK certificate is ${choiceName(match.offers.certification)}.`}
								use={`Use ${choiceName(match.offers.certification)}`}
								onUse={() => match.take("certification")}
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
							name="runningTimeMinutes"
							validators={{
								onSubmit: ({ value }) => {
									const minutes = parseRunningTime(value);
									return minutes === undefined
										? runningTimeProblem
										: problemWith(runningTimeMinutes, minutes);
								},
							}}
						>
							{(field) => (
								<TextField
									field={field}
									label="Running time"
									inputMode="numeric"
									className="w-28 tabular-nums"
									aside="minutes"
								/>
							)}
						</form.Field>
						{match.offers.runningTime ? (
							<TmdbOffer
								offer={`TMDB's running time is ${match.offers.runningTime} minutes.`}
								use={`Use ${match.offers.runningTime} minutes`}
								onUse={() => match.take("runningTime")}
							/>
						) : null}
						<form.Field
							name="review"
							validators={{
								onSubmit: ({ value }) => problemWith(review, value),
							}}
						>
							{(field) => <TextField field={field} label="Review" lines={8} />}
						</form.Field>
						{match.offers.review ? (
							<TmdbOffer
								offer={`TMDB's overview: ${match.offers.review}`}
								use="Use TMDB's overview"
								onUse={() => match.take("review")}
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
						<Poster path={match.shown?.posterPath ?? null} />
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

/** Buttons that fill in a Title number suggested for a new Title and for an older Title, if any. */
function TitleNumberSuggestions({
	suggested: { newTitle, olderTitle },
	onTake,
}: {
	suggested: SuggestedTitleNumbers;
	onTake: (titleNumber: number) => void;
}) {
	return (
		<>
			<Button
				type="button"
				variant="outline"
				size="sm"
				onClick={() => onTake(newTitle)}
			>
				New Title: {newTitle}
			</Button>
			{olderTitle === null ? null : (
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={() => onTake(olderTitle)}
				>
					Older Title: {olderTitle}
				</Button>
			)}
		</>
	);
}
