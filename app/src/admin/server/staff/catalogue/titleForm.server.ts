import { type QueryCreator, sql, type Transaction } from "kysely";
import type { TitleDetails, TmdbMatch } from "#/admin/lib/titleDetails";
import { sortTitle } from "#/shared/sortTitle";
import { newTitleRun } from "#/shared/titleNumber";
import type { DB } from "../../database.gen";
import type { TmdbClient } from "../../tmdb";
import type { ShopStaffDatabase } from "../connection.server";
import {
	creditFromTmdb,
	type TmdbMatchDetails,
	tmdbMatchDetails,
} from "../tmdbLookup.server";
import { type CategoryChoice, type Choice, choiceFrom } from "./choices.server";

/** The Title numbers suggested for a Title being added, each free. */
export type SuggestedTitleNumbers = {
	/** For a new Title: the next free number in the new-Title run. */
	newTitle: number;
	/** For an older Title: the lowest free number below the new-Title run, or null if none is. */
	olderTitle: number | null;
};

/**
 * The Title numbers to suggest for a Title being added, one for a new Title and one for an older
 * Title, as Staff decide which it is. Each is free: no Title has it, no merged Title had it, and
 * the old system never used it.
 */
export async function suggestedTitleNumbers(
	db: ShopStaffDatabase,
): Promise<SuggestedTitleNumbers> {
	return {
		newTitle: await suggestedNewTitleNumber(db),
		olderTitle: await suggestedOlderTitleNumber(db),
	};
}

/**
 * The Title numbers that aren't free: a Title's, a merged Title's old one, which Copy labels and
 * links still carry, and one the old system used.
 */
function takenTitleNumbers(db: QueryCreator<DB>) {
	return db
		.selectFrom("title")
		.select("title_number as number")
		.union(db.selectFrom("title_merge").select("old_title_number as number"))
		.union(db.selectFrom("used_title_number").select("title_number as number"));
}

/**
 * For a new Title: one more than the Title number of the newest Title in the new-Title run,
 * skipping numbers that aren't free. Newest is the Title added in the admin most recently, or,
 * before any have been, the one whose first Copy was bought most recently. Not one more than the
 * highest Title number in the run, since old "tc" records sit far above the newest Titles. The
 * run's first number, 20000, while it has no Titles; and past its last, 29999, once the run is
 * full.
 */
async function suggestedNewTitleNumber(db: ShopStaffDatabase): Promise<number> {
	// The last number in the run of taken numbers that starts at the newest Title's.
	const endOfRun = await db
		.with("taken", takenTitleNumbers)
		.with("first_bought", (db) =>
			db
				.selectFrom("copy")
				.innerJoin("release", "release.id", "copy.release_id")
				.select((eb) => [
					"release.title_number",
					eb.fn.min("copy.bought_date").as("bought_date"),
				])
				.groupBy("release.title_number"),
		)
		.with("newest", (db) =>
			db
				.selectFrom("title")
				.leftJoin(
					"first_bought",
					"first_bought.title_number",
					"title.title_number",
				)
				.select("title.title_number")
				.where((eb) =>
					eb.between("title.title_number", newTitleRun.first, newTitleRun.last),
				)
				// Imported Titles have no added-at time, and some no Copies.
				.orderBy("title.added_at", sql`desc nulls last`)
				.orderBy("first_bought.bought_date", sql`desc nulls last`)
				.orderBy("title.title_number", "desc")
				.limit(1),
		)
		.selectFrom("taken")
		.innerJoin("newest", (join) =>
			join.onRef("taken.number", ">=", "newest.title_number"),
		)
		.select("taken.number")
		.where(({ eb, not, exists, selectFrom }) =>
			not(
				exists(
					selectFrom("taken as next")
						.select("next.number")
						.where("next.number", "=", eb("taken.number", "+", 1)),
				),
			),
		)
		.orderBy("taken.number")
		.limit(1)
		.executeTakeFirst();
	return endOfRun ? endOfRun.number + 1 : newTitleRun.first;
}

/** For an older Title: the lowest free number below the new-Title run, or null if none is. */
async function suggestedOlderTitleNumber(
	db: ShopStaffDatabase,
): Promise<number | null> {
	const lowest = await db
		.with("taken", takenTitleNumbers)
		// The lowest free number is one more than a taken number, or 1. Short of the run.
		.with("candidate", (db) =>
			db
				.selectFrom("taken")
				.select((eb) => eb("taken.number", "+", 1).as("number"))
				.where("taken.number", "<", newTitleRun.first - 1)
				.union(db.selectNoFrom((eb) => eb.lit(1).as("number"))),
		)
		.selectFrom("candidate")
		.select("candidate.number")
		.where(({ not, exists, selectFrom }) =>
			not(
				exists(
					selectFrom("taken")
						.select("taken.number")
						.whereRef("taken.number", "=", "candidate.number"),
				),
			),
		)
		.orderBy("candidate.number")
		.limit(1)
		.executeTakeFirst();
	return lowest?.number ?? null;
}

/** What Staff pick from on the Title form. */
export type TitleFormChoices = {
	certifications: Choice[];
	languages: Choice[];
	/** By name. */
	categories: CategoryChoice[];
	/** By ISO code. */
	countries: Choice[];
};

/**
 * Every Certification, Language and Country, as the catalogue was imported with them, each by
 * description, then those with none, and every Category, by name.
 */
export async function titleFormChoices(
	db: ShopStaffDatabase,
): Promise<TitleFormChoices> {
	const choices = (table: "certification" | "language" | "country") =>
		db
			.selectFrom(table)
			.select(["code", "description"])
			.orderBy("description", sql`asc nulls last`)
			.orderBy("code")
			.execute();
	return {
		certifications: (await choices("certification")).map(choiceFrom),
		languages: (await choices("language")).map(choiceFrom),
		categories: await db
			.selectFrom("category")
			.select(["id", "description as name"])
			.orderBy("description")
			.orderBy("id")
			.execute(),
		countries: (await choices("country")).map(choiceFrom),
	};
}

/** What adding a Title did. */
export type TitleAdded =
	| { added: true; titleNumber: number }
	/** A Title has the Title number, or a merged Title had it, so nothing was saved. */
	| { added: false; reason: "titleNumberInUse" }
	/** The old system used the Title number, so nothing was saved. */
	| { added: false; reason: "titleNumberUsedBefore" }
	/** TMDB didn't answer for the Title's TMDB match, so nothing was saved. */
	| { added: false; reason: "tmdbDidNotAnswer" };

/**
 * Adds a Title with this Title number, added at `now`, unless the number is in use: another
 * Title has it, or a Title merged into another had it, as old Copy labels and links still carry.
 * Nor if the old system used it, as old discs, Rentals and links may still carry it. With a TMDB
 * match, it takes its poster and credits from TMDB, so adds nothing if TMDB doesn't answer.
 */
export async function addTitle(
	db: ShopStaffDatabase,
	tmdb: TmdbClient,
	{
		titleNumber,
		tmdbMatch,
		...details
	}: TitleDetails & { titleNumber: number },
	now: Date,
): Promise<TitleAdded> {
	const matchDetails = tmdbMatch
		? await tmdbMatchDetails(tmdb, tmdbMatch)
		: null;
	if (matchDetails?.answered === false) {
		return { added: false, reason: "tmdbDidNotAnswer" };
	}
	return await db.transaction().execute(async (trx) => {
		const merged = await trx
			.selectFrom("title_merge")
			.select("old_title_number")
			.where("old_title_number", "=", titleNumber)
			.executeTakeFirst();
		if (merged) {
			return { added: false, reason: "titleNumberInUse" };
		}
		const used = await trx
			.selectFrom("used_title_number")
			.select("title_number")
			.where("title_number", "=", titleNumber)
			.executeTakeFirst();
		if (used) {
			return { added: false, reason: "titleNumberUsedBefore" };
		}
		const title = await trx
			.insertInto("title")
			.values({
				title_number: titleNumber,
				...detailColumns(details),
				...tmdbColumns(tmdbMatch, matchDetails),
				added_at: now,
			})
			.onConflict((conflict) => conflict.column("title_number").doNothing())
			.returning("title_number")
			.executeTakeFirst();
		if (!title) {
			return { added: false, reason: "titleNumberInUse" };
		}
		await setMainLanguage(trx, titleNumber, details.mainLanguageCode);
		await setCategories(trx, titleNumber, details.categoryIds);
		await setCountries(trx, titleNumber, details.countryCodes);
		await creditFromTmdb(trx, titleNumber, matchDetails);
		return { added: true, titleNumber };
	});
}

/** A Title's TMDB match as its columns hold it, with the poster it takes from TMDB. */
function tmdbColumns(
	tmdbMatch: TmdbMatch | null,
	matchDetails: (TmdbMatchDetails & { answered: true }) | null,
) {
	return {
		tmdb_media_type: tmdbMatch?.mediaType ?? null,
		tmdb_id: tmdbMatch?.tmdbId ?? null,
		tmdb_poster_path: matchDetails?.posterPath ?? null,
	};
}

/**
 * A Title's details as its columns hold them: as typed, without spaces at either end, and none for
 * an alternative title or spellings left blank, as the Title form's checks give them.
 */
function detailColumns(details: Omit<TitleDetails, "tmdbMatch">) {
	const name = details.name.trim();
	return {
		name,
		alternative_title: details.alternativeTitle,
		alternative_spellings: details.alternativeSpellings,
		sort_title: sortTitle(name),
		year_made: details.yearMade,
		certification_code: details.certificationCode,
		rating: details.rating,
		description: details.review.trim(),
		running_time_minutes: details.runningTimeMinutes,
	};
}

/** What updating a Title did. */
export type TitleUpdated =
	| { updated: true }
	/** No Title has the Title number. */
	| { updated: false; reason: "noSuchTitle" }
	/** TMDB didn't answer for the Title's new TMDB match, so nothing was saved. */
	| { updated: false; reason: "tmdbDidNotAnswer" };

/**
 * Changes the Title with this Title number as the Title form has it: everything but its Title
 * number, which never changes. Its sort title follows its name. Its other Languages, which aren't
 * on the form, stay as they were.
 *
 * A new TMDB match gives it TMDB's poster, and TMDB's credits in place of the old match's, so
 * nothing changes if TMDB doesn't answer. With no match it has neither. A match that doesn't
 * change leaves its poster and credits as they are, without asking TMDB.
 */
export async function updateTitle(
	db: ShopStaffDatabase,
	tmdb: TmdbClient,
	{
		titleNumber,
		tmdbMatch,
		...details
	}: TitleDetails & { titleNumber: number },
): Promise<TitleUpdated> {
	const title = await db
		.selectFrom("title")
		.select(["tmdb_media_type", "tmdb_id"])
		.where("title_number", "=", titleNumber)
		.executeTakeFirst();
	if (!title) {
		return { updated: false, reason: "noSuchTitle" };
	}
	const matchChanged =
		title.tmdb_media_type !== (tmdbMatch?.mediaType ?? null) ||
		title.tmdb_id !== (tmdbMatch?.tmdbId ?? null);
	// Asked before the transaction, so it holds no connection while TMDB answers.
	const matchDetails =
		matchChanged && tmdbMatch ? await tmdbMatchDetails(tmdb, tmdbMatch) : null;
	if (matchDetails?.answered === false) {
		return { updated: false, reason: "tmdbDidNotAnswer" };
	}
	return await db.transaction().execute(async (trx) => {
		await trx
			.updateTable("title")
			.set({
				...detailColumns(details),
				...(matchChanged ? tmdbColumns(tmdbMatch, matchDetails) : {}),
			})
			.where("title_number", "=", titleNumber)
			.execute();
		await setMainLanguage(trx, titleNumber, details.mainLanguageCode);
		await setCategories(trx, titleNumber, details.categoryIds);
		await setCountries(trx, titleNumber, details.countryCodes);
		if (matchChanged) {
			await creditFromTmdb(trx, titleNumber, matchDetails);
		}
		return { updated: true };
	});
}

/**
 * Makes a Language a Title's main Language in place of the one it had, if any, keeping its other
 * Languages. One of those made its main Language is no longer one of them. A main Language that
 * doesn't change is left as it is, so one TMDB gave still says so.
 */
async function setMainLanguage(
	trx: Transaction<DB>,
	titleNumber: number,
	languageCode: string,
): Promise<void> {
	const main = await trx
		.selectFrom("title_language")
		.select("language_code")
		.where("title_number", "=", titleNumber)
		.where("is_main", "=", true)
		.executeTakeFirst();
	if (main?.language_code === languageCode) {
		return;
	}
	await trx
		.deleteFrom("title_language")
		.where("title_number", "=", titleNumber)
		.where("is_main", "=", true)
		.execute();
	await trx
		.insertInto("title_language")
		.values({
			title_number: titleNumber,
			language_code: languageCode,
			is_main: true,
		})
		.onConflict((conflict) =>
			conflict
				.columns(["title_number", "language_code"])
				.doUpdateSet({ is_main: true }),
		)
		.execute();
}

/** Puts a Title in these Categories, by number, in this order, and no others: at least one. */
async function setCategories(
	trx: Transaction<DB>,
	titleNumber: number,
	categoryIds: number[],
): Promise<void> {
	await trx
		.deleteFrom("title_category")
		.where("title_number", "=", titleNumber)
		.execute();
	await trx
		.insertInto("title_category")
		.values(
			categoryIds.map((id, index) => ({
				title_number: titleNumber,
				category_id: id,
				position: index + 1,
			})),
		)
		.execute();
}

/**
 * Makes these the Countries a Title was made in, and no others. The database refuses to commit a
 * Title made in none.
 */
async function setCountries(
	trx: Transaction<DB>,
	titleNumber: number,
	countryCodes: string[],
): Promise<void> {
	await trx
		.deleteFrom("title_country")
		.where("title_number", "=", titleNumber)
		.execute();
	await trx
		.insertInto("title_country")
		.values(
			countryCodes.map((code) => ({
				title_number: titleNumber,
				country_code: code,
			})),
		)
		.execute();
}
