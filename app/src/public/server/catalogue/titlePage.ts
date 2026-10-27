import type { NotNull } from "kysely";
import { byRole, type RoleCredits } from "#/shared/credits";
import { dayInBristol } from "#/shared/days";
import type { CatalogueDatabase } from "../connection";
import { personName } from "./names";

/** What the public website shows of a Title on its page. */
export type TitlePage = {
	titleNumber: number;
	name: string;
	secondTitle: string | null;
	yearMade: number | null;
	/** The path of its poster on TMDB's image server, or null for none. */
	posterPath: string | null;
	/** Its Certificate, as the shop writes it: U, Uc, PG, 12, 15, 18 or E. */
	certificate: string | null;
	/**
	 * How long it runs, by its Releases a visitor can rent, shortest first: one running time when
	 * they agree, or each with the Formats that run that long. None when no Release has one.
	 */
	runningTimes: RunningTime[];
	/** 1 to 5 stars. */
	starRating: number | null;
	review: string | null;
	/** The Categories it's in, in order: the first is its main Category. */
	categories: { id: number; name: string }[];
	/** The Languages it's spoken in: its main Language, then the others by name. */
	languages: { code: string; name: string }[];
	/** The Countries it was made in, by name. */
	countries: string[];
	/** Those credited as its Directors, in billing order: none when no one is. */
	directors: { personId: number; name: string }[];
	/**
	 * Who else is credited on it, its Directors left out, by Role, in the order the old system
	 * numbered the Roles: each Role headed as its people are, such as Starring, or by its name if
	 * it has nothing else.
	 */
	credits: RoleCredits[];
	/** How many times it has been rented since the shop's records began. */
	allTimeRentalCount: number;
	/** The Releases a visitor can rent, by Format. */
	releases: ReleaseOnPage[];
};

/** A running time, and the Formats of the Releases that run that long, in the Releases' order. */
export type RunningTime = { minutes: number; formats: string[] };

/** A Release a visitor can rent: one with a Copy in stock and not hidden, On the shelf or Out. */
export type ReleaseOnPage = {
	/** Its Format's code, unique among its Title's Releases. */
	formatCode: string;
	/** Its Format, as visitors read it: DVD, VHS, Blu-Ray and so on. */
	format: string;
	rentalPricePence: number | null;
	loanPeriodDays: number;
	stock: Stock;
};

/**
 * What a visitor is told of a Release's Copies: how many of them are On the shelf or, when none
 * are, the earliest Due date of an Out one that hasn't passed, or, when none has one still to come,
 * that they're all out: every one is Overdue, or has no Due date, as some imported Rentals have.
 */
export type Stock =
	| { state: "onTheShelf"; onTheShelf: number; copies: number }
	| { state: "dueBack"; dueDate: string }
	| { state: "allOut" };

/** The Director Role's ID: the old system's, which the clean catalogue keeps as its Roles' IDs. */
const directorRole = 1;

/**
 * What the Title page shows for a Title number: the publicly visible Title with it, or, for a
 * merged Title's, the Title number of the Title it was merged into.
 */
export type TitlePageFound = { title: TitlePage } | { mergedInto: number };

/**
 * The page of the publicly visible Title with this Title number, at `now`, the Title number it was
 * merged into if a merged Title had it, or null if neither.
 */
export async function titlePage(
	db: CatalogueDatabase,
	titleNumber: number,
	now: Date,
): Promise<TitlePageFound | null> {
	const title = await db
		.selectFrom("title")
		.innerJoin(
			"title_visibility",
			"title_visibility.title_number",
			"title.title_number",
		)
		.leftJoin("certification", "certification.code", "title.certification_code")
		.select([
			"title.title_number",
			"title.name",
			"title.second_title",
			"title.year_made",
			"title.tmdb_poster_path",
			"certification.code as certification_code",
			"certification.description as certification_description",
			"title.rating",
			"title.description",
			"title.all_time_rental_count",
		])
		.where("title.title_number", "=", titleNumber)
		.where("title_visibility.publicly_visible", "=", true)
		.executeTakeFirst();
	if (!title) {
		const merge = await db
			.selectFrom("title_merge")
			.select("surviving_title_number")
			.where("old_title_number", "=", titleNumber)
			.executeTakeFirst();
		return merge ? { mergedInto: merge.surviving_title_number } : null;
	}
	// Fetched first, as its running times come from them too.
	const releases = (
		await db
			.selectFrom("release_stock")
			.innerJoin("release", "release.id", "release_stock.release_id")
			.innerJoin("format", "format.code", "release.format_code")
			.select((eb) => [
				"format.code as format_code",
				eb.fn.coalesce("format.description", "format.code").as("format"),
				"release.rental_price_pence",
				"release.loan_period_days",
				"release.running_time_minutes",
				"release_stock.copies",
				"release_stock.on_the_shelf",
				"release_stock.due_dates",
			])
			// A view's columns are never typed as not null.
			.$narrowType<{
				copies: NotNull;
				on_the_shelf: NotNull;
				due_dates: NotNull;
			}>()
			.where("release_stock.title_number", "=", titleNumber)
			.orderBy("format.description", (order) => order.asc().nullsLast())
			.orderBy("format.code")
			.execute()
	).map((release) => ({ ...release, format: formatName(release.format) }));
	// Fetched first, as its Directors and its other credits both come from them.
	const credits = (
		await db
			.selectFrom("credit")
			.innerJoin("person", "person.id", "credit.person_id")
			.innerJoin("role", "role.id", "credit.role_id")
			.select((eb) => [
				"role.id as roleId",
				eb.fn.coalesce("role.person_verb", "role.description").as("role"),
				"person.id as personId",
				"person.forenames",
				"person.surname",
			])
			.where("credit.title_number", "=", titleNumber)
			.orderBy("credit.role_id")
			.orderBy("credit.billing_order")
			.orderBy("person.forenames")
			.orderBy("person.surname")
			.orderBy("person.id")
			.execute()
	).map(({ forenames, surname, ...credit }) => ({
		...credit,
		name: personName(forenames, surname),
	}));
	return {
		title: {
			titleNumber: title.title_number,
			name: title.name,
			secondTitle: title.second_title,
			yearMade: title.year_made,
			posterPath: title.tmdb_poster_path,
			certificate: title.certification_description ?? title.certification_code,
			runningTimes: runningTimesOf(releases),
			starRating: title.rating,
			review: title.description,
			categories: await db
				.selectFrom("title_category")
				.innerJoin("category", "category.id", "title_category.category_id")
				.select(["category.id", "category.description as name"])
				.where("title_category.title_number", "=", titleNumber)
				.orderBy("title_category.position")
				.execute(),
			languages: await db
				.selectFrom("title_language")
				.innerJoin("language", "language.code", "title_language.language_code")
				.select((eb) => [
					"language.code",
					eb.fn.coalesce("language.description", "language.code").as("name"),
				])
				.where("title_language.title_number", "=", titleNumber)
				.orderBy("title_language.is_main", "desc")
				.orderBy("name")
				.orderBy("language.code")
				.execute(),
			countries: (
				await db
					.selectFrom("title_country")
					.innerJoin("country", "country.code", "title_country.country_code")
					.select("country.description")
					.where("title_country.title_number", "=", titleNumber)
					.orderBy("country.description")
					.execute()
			).map((country) => country.description),
			directors: credits
				.filter((credit) => credit.roleId === directorRole)
				.map(({ personId, name }) => ({ personId, name })),
			credits: byRole(
				credits.filter((credit) => credit.roleId !== directorRole),
			),
			allTimeRentalCount: title.all_time_rental_count,
			releases: releases.map((release) => ({
				formatCode: release.format_code,
				format: release.format,
				rentalPricePence: release.rental_price_pence,
				loanPeriodDays: release.loan_period_days,
				// Worked out here from the request's time, as a query that called now() wouldn't
				// be cached.
				stock: stockAt(release, now),
			})),
		},
	};
}

/**
 * A Release's stock as a visitor is told it at `now`: how many of its Copies are On the shelf or,
 * with none, the earliest Due date that hasn't passed. A Copy due today isn't Overdue yet.
 */
function stockAt(
	release: { copies: number; on_the_shelf: number; due_dates: string[] },
	now: Date,
): Stock {
	if (release.on_the_shelf > 0) {
		return {
			state: "onTheShelf",
			onTheShelf: release.on_the_shelf,
			copies: release.copies,
		};
	}
	const today = dayInBristol(now);
	// Earliest first, and as YYYY-MM-DD, which sorts as the days do.
	const dueDate = release.due_dates.find((day) => day >= today);
	return dueDate ? { state: "dueBack", dueDate } : { state: "allOut" };
}

/**
 * A Format's name as visitors read it: as the shop names it, but without the "Only" or "Format"
 * the old system put after some, so DVD Only is DVD, and VHS Format and VHS Only are both VHS.
 */
function formatName(name: string): string {
	return name.replace(/ (Only|Format)$/, "");
}

/** The running times of Releases, shortest first, each with the Formats that run that long. */
function runningTimesOf(
	releases: { format: string; running_time_minutes: number | null }[],
): RunningTime[] {
	const formatsByMinutes = new Map<number, string[]>();
	for (const { format, running_time_minutes: minutes } of releases) {
		if (minutes !== null) {
			formatsByMinutes.set(minutes, [
				...(formatsByMinutes.get(minutes) ?? []),
				format,
			]);
		}
	}
	return [...formatsByMinutes]
		.sort(([one], [other]) => one - other)
		.map(([minutes, formats]) => ({ minutes, formats }));
}
