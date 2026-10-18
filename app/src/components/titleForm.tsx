import { type AnyFieldApi, useForm } from "@tanstack/react-form";
import { ArrowDownIcon, ArrowUpIcon, XIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { NativeSelect } from "#/components/nativeSelect";
import { problemWith, TextField } from "#/components/textField";
import { type ShownMatch, TmdbLookup } from "#/components/tmdbLookup";
import { Button } from "#/components/ui/button";
import { Label } from "#/components/ui/label";
import { useStaffFn } from "#/components/useStaffFn";
import { choiceName, formatStars } from "#/lib/format";
import {
	countryCodes,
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
import type {
	CategoryChoice,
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
 * The Title form, the website admin's: the Title number when adding, then name, year made, TMDB
 * match, certificate, star rating, main Language, review, Categories in order and Countries. Only
 * a name and a Country are needed. A choice left blank is saved as none. Picking a TMDB match puts
 * in TMDB's name and year, fills in what else TMDB has that Staff left blank, and offers the rest,
 * but for Countries Staff have chosen.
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
					<CategoriesField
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
	ids,
	choices,
	onChange,
}: {
	ids: number[];
	choices: CategoryChoice[];
	onChange: (ids: number[]) => void;
}) {
	const byId = new Map(choices.map((choice) => [choice.id, choice.name]));
	const name = (id: number) => byId.get(id) ?? "Unknown Category";

	return (
		<fieldset className="space-y-2">
			<legend className="text-sm leading-none font-medium">Categories</legend>
			{ids.length === 0 ? (
				<p className="text-sm text-muted-foreground">In no Categories.</p>
			) : (
				<ol className="space-y-1">
					{ids.map((id, index) => (
						<li key={id} className="flex items-center gap-2">
							<span className="w-6 text-right text-sm text-muted-foreground tabular-nums">
								{index + 1}.
							</span>
							<span className="flex-1">{name(id)}</span>
							<Button
								type="button"
								variant="ghost"
								size="icon-sm"
								aria-label={`Move ${name(id)} up`}
								disabled={index === 0}
								onClick={() => onChange(movedCategory(ids, id, -1))}
							>
								<ArrowUpIcon />
							</Button>
							<Button
								type="button"
								variant="ghost"
								size="icon-sm"
								aria-label={`Move ${name(id)} down`}
								disabled={index === ids.length - 1}
								onClick={() => onChange(movedCategory(ids, id, 1))}
							>
								<ArrowDownIcon />
							</Button>
							<Button
								type="button"
								variant="ghost"
								size="icon-sm"
								aria-label={`Remove ${name(id)}`}
								onClick={() => onChange(ids.filter((other) => other !== id))}
							>
								<XIcon />
							</Button>
						</li>
					))}
				</ol>
			)}
			<AddChoice
				label="Add a Category"
				choices={choices.map((choice) => ({
					key: choice.id,
					name: choice.name,
				}))}
				chosen={ids}
				onAdd={(id) => onChange([...ids, id])}
			/>
		</fieldset>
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
		<fieldset
			className="space-y-2"
			aria-invalid={errors.length > 0}
			aria-describedby={errors.length > 0 ? `${field.name}-errors` : undefined}
		>
			<legend className="text-sm leading-none font-medium">Countries</legend>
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
								<XIcon />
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
			{errors.length > 0 ? (
				<div id={`${field.name}-errors`}>
					{errors.map((error) => (
						<p key={error} className="text-sm text-destructive">
							{error}
						</p>
					))}
				</div>
			) : null}
		</fieldset>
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
		<NativeSelect
			aria-label={label}
			value=""
			onChange={(event) => {
				const choice = choices.find(
					(choice) => String(choice.key) === event.target.value,
				);
				if (choice) {
					onAdd(choice.key);
				}
			}}
		>
			<option value="">{label}…</option>
			{choices
				.filter((choice) => !chosen.includes(choice.key))
				.map((choice) => (
					<option key={choice.key} value={choice.key}>
						{choice.name}
					</option>
				))}
		</NativeSelect>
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
