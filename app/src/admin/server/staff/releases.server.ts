import type { ReleaseTerms } from "#/admin/lib/releaseTerms";
import type { Choice } from "./catalogue.server";
import type { ShopStaffDatabase } from "./connection.server";
import { dayInBristol, dayInBristolOf } from "./days";
import { startingTerms, termColumns, termsOf } from "./rentalTerms";

/** A Title on one Format, as its Title's page shows it. */
export type TitleRelease = {
	format: Choice;
	/**
	 * What a Rental of it starts on. Back-catalogue terms stand in for a rental price or overdue
	 * rate it has none of, as some imported ones haven't, as they do at the counter.
	 */
	terms: ReleaseTerms;
	/**
	 * The day in Bristol it moved to back-catalogue terms by itself, as YYYY-MM-DD, or null if it
	 * hasn't. It moves only once, so it stays on any terms Staff give it after.
	 */
	movedToBackCatalogueOn: string | null;
	/** By Copy label, Retired ones too. */
	copies: ReleaseCopy[];
	/** What Copies Staff add to it start with. */
	newCopies: NewCopyDefaults;
};

/** What new Copies of a Release start with, which Staff can change. */
export type NewCopyDefaults = {
	/** Today in Bristol, as YYYY-MM-DD. */
	boughtDate: string;
	/**
	 * The screen ratio of the Copy last added to the Release that has one, such as "1.85", or null
	 * if none has.
	 */
	screenRatio: string | null;
};

/** One of a Release's Copies, as its Title's page shows it. */
export type ReleaseCopy = {
	copyLabel: string;
	/** Its Copy state, as Staff read it: in stock while it's Out, as every Copy Out is. */
	copyState: string;
	/** Its Rental while it's Out, or null if it isn't Out. */
	out: CopyOutTo | null;
	/** As YYYY-MM-DD, or null if the old system didn't record it. */
	boughtDate: string | null;
	/** Such as "1.85", or null if it has none. */
	screenRatio: string | null;
};

/** Who has a Copy Out, and when it's due back. */
export type CopyOutTo = {
	member: {
		memberNumber: number;
		forenames: string | null;
		surname: string | null;
	};
	/** The day it's due back in Bristol, as YYYY-MM-DD. Imported Rentals may have none. */
	dueDate: string | null;
};

/**
 * Who has a Copy Out and when it's due, from the columns of its Rental Out and that Rental's
 * Member, or null if it isn't Out.
 */
export function copyOutTo(copy: {
	out_member_number: number | null;
	out_member_forenames: string | null;
	out_member_surname: string | null;
	out_due_date: string | null;
}): CopyOutTo | null {
	if (copy.out_member_number === null) {
		return null;
	}
	return {
		member: {
			memberNumber: copy.out_member_number,
			forenames: copy.out_member_forenames,
			surname: copy.out_member_surname,
		},
		dueDate: copy.out_due_date,
	};
}

/**
 * The Title's Releases, by their Formats' descriptions, then those with none, each with its Copies
 * and what new ones added `now` start with.
 */
export async function titleReleases(
	db: ShopStaffDatabase,
	titleNumber: number,
	now: Date,
): Promise<TitleRelease[]> {
	const releases = await db
		.selectFrom("release")
		.innerJoin("format", "format.code", "release.format_code")
		.select([
			"release.id",
			"format.code",
			"format.description",
			"release.rental_price_pence",
			"release.loan_period_days",
			"release.overdue_rate_pence",
			"release.moved_to_back_catalogue_on",
		])
		.where("release.title_number", "=", titleNumber)
		.orderBy("format.description", (order) => order.asc().nullsLast())
		.orderBy("format.code")
		.execute();
	const copies = await db
		.selectFrom("copy")
		.innerJoin("release", "release.id", "copy.release_id")
		.innerJoin("copy_state", "copy_state.code", "copy.copy_state_code")
		.leftJoin("shop.rental as out", (join) =>
			join.onRef("out.copy_id", "=", "copy.id").on("out.ending", "is", null),
		)
		.leftJoin("shop.member as out_member", "out_member.id", "out.member_id")
		.select([
			"copy.release_id",
			"copy.label",
			"copy.bought_date",
			"copy.screen_ratio",
			"copy_state.description as copy_state",
			"out_member.member_number as out_member_number",
			"out_member.forenames as out_member_forenames",
			"out_member.surname as out_member_surname",
			// Due dates are days in Bristol, whatever time of day the Rental is due.
			dayInBristolOf("out.due_at").as("out_due_date"),
		])
		.where("release.title_number", "=", titleNumber)
		.orderBy("copy.label")
		.execute();
	// Each Release's Copy added last that has a screen ratio, whenever it was bought. Imported
	// Copies were added in Copy label order.
	const latestScreenRatios = await db
		.selectFrom("copy")
		.innerJoin("release", "release.id", "copy.release_id")
		.select(["copy.release_id", "copy.screen_ratio"])
		.distinctOn("copy.release_id")
		.where("release.title_number", "=", titleNumber)
		.where("copy.screen_ratio", "is not", null)
		.orderBy("copy.release_id")
		.orderBy("copy.id", "desc")
		.execute();
	const boughtDate = dayInBristol(now);
	return releases.map((release) => ({
		format: { code: release.code, description: release.description },
		terms: termsOf(release),
		movedToBackCatalogueOn: release.moved_to_back_catalogue_on,
		copies: copies
			.filter((copy) => copy.release_id === release.id)
			.map((copy) => ({
				copyLabel: copy.label,
				copyState: copy.copy_state,
				boughtDate: copy.bought_date,
				screenRatio: copy.screen_ratio,
				out: copyOutTo(copy),
			})),
		newCopies: {
			boughtDate,
			screenRatio:
				latestScreenRatios.find((copy) => copy.release_id === release.id)
					?.screen_ratio ?? null,
		},
	}));
}

/** What Staff choose from to add a Release to a Title. */
export type NewReleaseChoices = {
	/** The Formats it has no Release in, by description, then those with none. */
	formats: Choice[];
	/** The terms a new Release of it starts on. */
	terms: ReleaseTerms;
};

/**
 * What Staff choose from to add a Release to the Title with this Title number, or null if no
 * Title has it: the Formats it has no Release in, and the terms a new one starts on.
 */
export async function newReleaseChoices(
	db: ShopStaffDatabase,
	titleNumber: number,
): Promise<NewReleaseChoices | null> {
	if (!(await titleExists(db, titleNumber))) {
		return null;
	}
	const formats = await db
		.selectFrom("format")
		.select(["code", "description"])
		.where(({ not, exists, selectFrom }) =>
			not(
				exists(
					selectFrom("release")
						.select("release.id")
						.whereRef("release.format_code", "=", "format.code")
						.where("release.title_number", "=", titleNumber),
				),
			),
		)
		.orderBy("description", (order) => order.asc().nullsLast())
		.orderBy("code")
		.execute();
	return {
		formats: formats.map(({ code, description }) => ({ code, description })),
		terms: startingTerms(titleNumber),
	};
}

/** What adding a Release did. */
export type ReleaseAdded =
	| { added: true }
	/** The Title has a Release in the Format already, so nothing was added. */
	| { added: false; reason: "formatTaken" }
	/** No Title has the Title number. */
	| { added: false; reason: "noSuchTitle" }
	/** The shop has no such Format. */
	| { added: false; reason: "noSuchFormat" };

/**
 * Adds a Release of the Title in the Format, on the terms a new one starts on: new-Title terms in
 * the new-Title run, back-catalogue terms otherwise. Refused if the Title has a Release in the
 * Format already, as a Title has at most one per Format.
 */
export async function addRelease(
	db: ShopStaffDatabase,
	{ titleNumber, formatCode }: { titleNumber: number; formatCode: string },
): Promise<ReleaseAdded> {
	if (!(await titleExists(db, titleNumber))) {
		return { added: false, reason: "noSuchTitle" };
	}
	const format = await db
		.selectFrom("format")
		.select("code")
		.where("code", "=", formatCode)
		.executeTakeFirst();
	if (!format) {
		return { added: false, reason: "noSuchFormat" };
	}
	const release = await db
		.insertInto("release")
		.values({
			title_number: titleNumber,
			format_code: formatCode,
			...termColumns(startingTerms(titleNumber)),
		})
		.onConflict((conflict) =>
			conflict.columns(["title_number", "format_code"]).doNothing(),
		)
		.returning("id")
		.executeTakeFirst();
	return release ? { added: true } : { added: false, reason: "formatTaken" };
}

/** What changing a Release's terms did. */
export type ReleaseTermsUpdated =
	| { updated: true }
	/** The Title has no Release in the Format, or no Title has the Title number. */
	| { updated: false; reason: "noSuchRelease" };

/**
 * Changes the rental price, loan period and overdue rate of the Title's Release in the Format.
 * Rentals of it already Out keep the terms they went out with.
 */
export async function updateReleaseTerms(
	db: ShopStaffDatabase,
	{
		titleNumber,
		formatCode,
		...terms
	}: ReleaseTerms & { titleNumber: number; formatCode: string },
): Promise<ReleaseTermsUpdated> {
	const release = await db
		.updateTable("release")
		.set(termColumns(terms))
		.where("title_number", "=", titleNumber)
		.where("format_code", "=", formatCode)
		.returning("id")
		.executeTakeFirst();
	return release
		? { updated: true }
		: { updated: false, reason: "noSuchRelease" };
}

/** What removing a Release did. */
export type ReleaseRemoved =
	| { removed: true }
	/** It has Copies, Retired ones included, so it's kept. */
	| { removed: false; reason: "hasCopies" }
	/** The Title has no Release in the Format, or no Title has the Title number. */
	| { removed: false; reason: "noSuchRelease" };

/**
 * Removes the Title's Release in the Format completely, as one added by mistake, unless it has
 * Copies, Retired ones included.
 */
export async function removeRelease(
	db: ShopStaffDatabase,
	{ titleNumber, formatCode }: { titleNumber: number; formatCode: string },
): Promise<ReleaseRemoved> {
	return await db.transaction().execute(async (trx) => {
		// Holds the Title, as adding Copies does, so Copies added to the Release at the same time
		// either wait for it to go or are found here.
		await trx
			.selectFrom("title")
			.select("title_number")
			.where("title_number", "=", titleNumber)
			.forNoKeyUpdate()
			.execute();
		const release = await trx
			.selectFrom("release")
			.select("id")
			.where("title_number", "=", titleNumber)
			.where("format_code", "=", formatCode)
			.executeTakeFirst();
		if (!release) {
			return { removed: false, reason: "noSuchRelease" };
		}
		const copy = await trx
			.selectFrom("copy")
			.select("id")
			.where("release_id", "=", release.id)
			.executeTakeFirst();
		if (copy) {
			return { removed: false, reason: "hasCopies" };
		}
		await trx.deleteFrom("release").where("id", "=", release.id).execute();
		return { removed: true };
	});
}

/** Whether a Title has this Title number. */
async function titleExists(
	db: ShopStaffDatabase,
	titleNumber: number,
): Promise<boolean> {
	const title = await db
		.selectFrom("title")
		.select("title_number")
		.where("title_number", "=", titleNumber)
		.executeTakeFirst();
	return title !== undefined;
}
