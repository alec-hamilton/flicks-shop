import { sql, type Transaction } from "kysely";
import type { TmdbMatch } from "#/admin/lib/titleDetails";
import { directorRole } from "#/shared/roles";
import type { DB } from "../database.gen";
import {
	type TmdbClient,
	type TmdbFilmDetails,
	type TmdbSeriesDetails,
	TmdbUnavailable,
} from "../tmdb";
import type { Choice } from "./catalogue.server";
import type { ShopStaffDatabase } from "./connection.server";

/**
 * The TMDB lookup on the Title form: Staff search TMDB by name and year and pick the film or
 * series that is the Title, its TMDB match.
 */

export type { TmdbMatch };

/** A film or series a TMDB search found, with what picking it would fill in. */
export type TmdbCandidate = {
	tmdbMatch: TmdbMatch;
	name: string;
	/** The year it came out, as TMDB has it, or null if TMDB doesn't know. */
	year: number | null;
	/** The path of its poster on TMDB's image server, or null if it has none. */
	posterPath: string | null;
	/** TMDB's overview of it, offered as the review, or null if it has none. */
	overview: string | null;
	/**
	 * The Language of its original language, offered as the main Language: the one Language with
	 * that ISO 639-1 code, or null if none has it or several do, as ISO 639-1 doesn't tell apart
	 * Mandarin and Cantonese.
	 */
	mainLanguage: Choice | null;
};

/** What a TMDB search found, unless TMDB didn't answer. */
export type TmdbSearch =
	| { answered: true; candidates: TmdbCandidate[] }
	| { answered: false };

/**
 * Searches TMDB for what could be called `name`, made in `yearMade` if given: its films, then its
 * TV series, each in the order TMDB ranks them.
 */
export async function searchTmdb(
	db: ShopStaffDatabase,
	tmdb: TmdbClient,
	{ name, yearMade }: { name: string; yearMade: number | null },
): Promise<TmdbSearch> {
	const year = yearMade ?? undefined;
	let found: (Omit<TmdbCandidate, "mainLanguage"> & {
		originalLanguage: string;
	})[];
	try {
		const [films, tv] = await Promise.all([
			tmdb.searchFilms(name, year),
			tmdb.searchTv(name, year),
		]);
		found = [
			...films.results.map((film) => ({
				tmdbMatch: { mediaType: "movie" as const, tmdbId: film.id },
				name: film.title,
				year: yearOf(film.release_date),
				posterPath: film.poster_path,
				overview: tmdbText(film.overview),
				originalLanguage: film.original_language,
			})),
			...tv.results.map((series) => ({
				tmdbMatch: { mediaType: "tv" as const, tmdbId: series.id },
				name: series.name,
				year: yearOf(series.first_air_date),
				posterPath: series.poster_path,
				overview: tmdbText(series.overview),
				originalLanguage: series.original_language,
			})),
		];
	} catch (error) {
		if (error instanceof TmdbUnavailable) {
			return { answered: false };
		}
		throw error;
	}
	const languages = await languagesByIsoCode(
		db,
		found.map((candidate) => candidate.originalLanguage),
	);
	return {
		answered: true,
		candidates: found.map(({ originalLanguage, ...candidate }) => ({
			...candidate,
			mainLanguage: languages.get(originalLanguage) ?? null,
		})),
	};
}

/**
 * The Language with each of these ISO 639-1 codes, by code, where one Language has it. A code
 * none has, or several do, has none.
 */
async function languagesByIsoCode(
	db: ShopStaffDatabase,
	isoCodes: string[],
): Promise<Map<string, Choice>> {
	if (isoCodes.length === 0) {
		return new Map();
	}
	const languages = await db
		.selectFrom("language")
		.select(["code", "description", "iso_639_1_code"])
		.where("iso_639_1_code", "in", isoCodes)
		.execute();
	const byIsoCode = new Map<string, Choice>();
	for (const isoCode of new Set(isoCodes)) {
		const [only, ...others] = languages.filter(
			(language) => language.iso_639_1_code === isoCode,
		);
		if (only && others.length === 0) {
			byIsoCode.set(isoCode, {
				code: only.code,
				description: only.description,
			});
		}
	}
	return byIsoCode;
}

/**
 * What picking a TMDB match fills in beyond what its search result has, from its details, unless
 * TMDB didn't answer.
 */
export type TmdbPickDetails =
	| {
			answered: true;
			/**
			 * The shop's Certificate with the code of its UK release's, whatever its case, or null if
			 * it has none.
			 */
			certification: Choice | null;
			/**
			 * The shop's Countries with the ISO codes of the countries it was made in, by description.
			 * A country no Country has is left out.
			 */
			countries: Choice[];
			/** How long a film runs, in minutes, or null for a TV series or a film TMDB doesn't know. */
			runningTimeMinutes: number | null;
	  }
	| { answered: false };

/**
 * What picking this TMDB match fills in beyond what its search result has: the Certificate of its
 * UK release, as the BBFC gave it, the Countries it was made in, TMDB's origin countries, and, for
 * a film, its running time. A 12A, which is a cinema certificate, is the 12 its disc would carry.
 * TMDB knows only how long a TV series' episodes run, not how long a disc of them does, so a series
 * has no running time.
 */
export async function tmdbPickDetails(
	db: ShopStaffDatabase,
	tmdb: TmdbClient,
	{ mediaType, tmdbId }: TmdbMatch,
): Promise<TmdbPickDetails> {
	let ukCertificate: string | null;
	let originCountries: string[];
	let runningTimeMinutes: number | null = null;
	try {
		if (mediaType === "movie") {
			const film = await tmdb.film(tmdbId);
			ukCertificate = filmUkCertificate(film);
			originCountries = film.origin_country;
			runningTimeMinutes = film.runtime || null;
		} else {
			const series = await tmdb.series(tmdbId);
			ukCertificate = seriesUkCertificate(series);
			originCountries = series.origin_country;
		}
	} catch (error) {
		if (error instanceof TmdbUnavailable) {
			return { answered: false };
		}
		throw error;
	}
	return {
		answered: true,
		certification:
			ukCertificate === null
				? null
				: await certificationWithCode(
						db,
						ukCertificate.toUpperCase() === "12A" ? "12" : ukCertificate,
					),
		countries: await countriesWithIsoCodes(db, originCountries),
		runningTimeMinutes,
	};
}

/** The shop's Certificate with this code, whatever its case, or null if it has none. */
async function certificationWithCode(
	db: ShopStaffDatabase,
	code: string,
): Promise<Choice | null> {
	const certification = await db
		.selectFrom("certification")
		.select(["code", "description"])
		.where(sql<string>`upper(code)`, "=", code.toUpperCase())
		.executeTakeFirst();
	return certification ?? null;
}

/** The shop's Countries with these ISO codes, by description. A code no Country has has none. */
async function countriesWithIsoCodes(
	db: ShopStaffDatabase,
	isoCodes: string[],
): Promise<Choice[]> {
	if (isoCodes.length === 0) {
		return [];
	}
	return await db
		.selectFrom("country")
		.select(["code", "description"])
		.where("code", "in", isoCodes)
		.orderBy("description")
		.orderBy("code")
		.execute();
}

/** TMDB's release type for a film's release on disc. */
const physicalRelease = 5;

/**
 * The certificate a film carries in the UK: its latest physical release's, the disc a shop
 * rents, or failing that its latest release's that has one. Null if none has.
 */
function filmUkCertificate(film: TmdbFilmDetails): string | null {
	const [latest] = film.release_dates.results
		.filter((country) => country.iso_3166_1 === "GB")
		.flatMap((country) => country.release_dates)
		.filter((release) => release.certification.trim() !== "")
		.sort(
			(one, other) =>
				Number(other.type === physicalRelease) -
					Number(one.type === physicalRelease) ||
				other.release_date.localeCompare(one.release_date),
		);
	return latest ? latest.certification.trim() : null;
}

/** The rating a TV series carries in the UK, or null if TMDB has none. */
function seriesUkCertificate(series: TmdbSeriesDetails): string | null {
	const rating = series.content_ratings.results
		.find((country) => country.iso_3166_1 === "GB")
		?.rating.trim();
	return rating ? rating : null;
}

/** The year of a TMDB date, YYYY-MM-DD, or null for an empty one. */
function yearOf(date: string): number | null {
	return /^\d{4}/.test(date) ? Number(date.slice(0, 4)) : null;
}

/** Text TMDB gives, without spaces at either end, or null if it gives none. */
function tmdbText(text: string): string | null {
	const trimmed = text.trim();
	return trimmed === "" ? null : trimmed;
}

/**
 * What a Title takes from its TMDB match, its poster and the people TMDB credits, unless TMDB
 * didn't answer.
 */
export type TmdbMatchDetails =
	| {
			answered: true;
			posterPath: string | null;
			/** Its directors' names, in TMDB's order. */
			directors: string[];
			/** Its first-billed cast's names, in billing order. */
			stars: string[];
	  }
	| { answered: false };

/** The most Star credits a Title takes from its TMDB match. */
const mostStarCredits = 8;

/**
 * What a Title takes from this TMDB match: its poster, its directors, and the first 8 of its cast
 * in billing order, each once.
 */
export async function tmdbMatchDetails(
	tmdb: TmdbClient,
	{ mediaType, tmdbId }: TmdbMatch,
): Promise<TmdbMatchDetails> {
	try {
		const { poster_path, credits } =
			mediaType === "movie"
				? await tmdb.film(tmdbId)
				: await tmdb.series(tmdbId);
		return {
			answered: true,
			posterPath: poster_path,
			directors: eachOnce(
				credits.crew
					.filter((credit) => credit.job === "Director")
					.map((credit) => credit.name),
			),
			stars: eachOnce(
				[...credits.cast]
					.sort((one, other) => one.order - other.order)
					.map((credit) => credit.name),
			).slice(0, mostStarCredits),
		};
	} catch (error) {
		if (error instanceof TmdbUnavailable) {
			return { answered: false };
		}
		throw error;
	}
}

/** Names as TMDB gives them, with their spacing tidied, each once whatever its case, in order. */
function eachOnce(names: string[]): string[] {
	const seen = new Set<string>();
	const once: string[] = [];
	for (const name of names) {
		const tidied = name.trim().replace(/\s+/gu, " ");
		const key = nameKey(tidied);
		if (tidied !== "" && !seen.has(key)) {
			seen.add(key);
			once.push(tidied);
		}
	}
	return once;
}

/** The Star Role's ID, the old system's: the TMDB lookup credits people as Stars and Directors. */
const starRole = 2;

/**
 * Credits the people TMDB credits on a Title's TMDB match, as Directors and Stars in billing
 * order, in place of any credits an earlier match gave it. Credits the shop recorded stay as they
 * are, a Person's one TMDB also credits in the same Role included.
 */
export async function creditFromTmdb(
	trx: Transaction<DB>,
	titleNumber: number,
	details: (TmdbMatchDetails & { answered: true }) | null,
): Promise<void> {
	await trx
		.deleteFrom("credit")
		.where("title_number", "=", titleNumber)
		.where("from_tmdb", "=", true)
		.execute();
	if (!details) {
		return;
	}
	const credited = [
		...details.directors.map((name, index) => ({
			name,
			role: directorRole,
			billing: index + 1,
		})),
		...details.stars.map((name, index) => ({
			name,
			role: starRole,
			billing: index + 1,
		})),
	];
	if (credited.length === 0) {
		return;
	}
	const people = await peopleNamed(
		trx,
		credited.map((credit) => credit.name),
	);
	await trx
		.insertInto("credit")
		.values(
			credited.map((credit) => ({
				title_number: titleNumber,
				person_id: people.get(nameKey(credit.name)) as number,
				role_id: credit.role,
				billing_order: credit.billing,
				from_tmdb: true,
			})),
		)
		.onConflict((conflict) =>
			conflict.columns(["title_number", "person_id", "role_id"]).doNothing(),
		)
		.execute();
}

/** A Person's whole name, forenames then surname, as Staff read it. */
export const personName = sql<string>`concat_ws(' ', person.forenames, person.surname)`;

/** A name as `peopleNamed` keys it, ignoring case. */
function nameKey(name: string): string {
	return name.toUpperCase();
}

/**
 * The Person each of these names, as TMDB gives them, is, by `nameKey`. That is the Person whose
 * forenames and surname together are the name, ignoring case, the first added if several are.
 * Anyone else is added as a new Person, in capitals as the shop writes names, their last word
 * their surname.
 */
async function peopleNamed(
	trx: Transaction<DB>,
	names: string[],
): Promise<Map<string, number>> {
	const { rows: found } = await sql<{ name: string; id: number }>`
		select tmdb.name, min(person.id) as id
		  from unnest(${sql.val(names)}::text[]) as tmdb (name)
		  join public.person on upper(${personName}) = upper(tmdb.name)
		 group by tmdb.name
	`.execute(trx);
	const people = new Map(
		found.map((person) => [nameKey(person.name), person.id]),
	);
	for (const name of names) {
		if (!people.has(nameKey(name))) {
			const words = name.split(" ");
			const surname = words.pop() as string;
			const forenames = words.join(" ");
			const added = await trx
				.insertInto("person")
				.values({
					forenames: forenames === "" ? null : sql<string>`upper(${forenames})`,
					surname: sql<string>`upper(${surname})`,
				})
				.returning("id")
				.executeTakeFirstOrThrow();
			people.set(nameKey(name), added.id);
		}
	}
	return people;
}
