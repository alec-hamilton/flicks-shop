import { type CopyStateCode, copyStateCode } from "#/admin/lib/copyDetails";
import { copyLabelTyped } from "#/admin/lib/copyLabel";
import type { ReleaseTerms } from "#/admin/lib/releaseTerms";
import type { Choice } from "./catalogue.server";
import type { ShopStaffDatabase } from "./connection.server";
import { copyLabelsLeft } from "./copyLabels";
import { dayInBristolOf } from "./days";
import { type Note, notesAbout } from "./notes.server";
import { type CopyOutTo, copyOutTo } from "./releases.server";
import { termsOf } from "./rentalTerms";

/** A Copy, as its page shows it. */
export type CopyPage = {
	copyLabel: string;
	titleNumber: number;
	titleName: string;
	/** The Release it's a Copy of. */
	release: {
		format: Choice;
		/** What a Rental of it starts on, as its Title's page shows them. */
		terms: ReleaseTerms;
	};
	/** In stock while it's Out, as every Copy Out is. */
	copyState: CopyStateChoice;
	/** Its Rental while it's Out, or null if it isn't Out. */
	out: CopyOutTo | null;
	/** How many times it's been rented, Out and ended alike, imported Rentals included. */
	rentalCount: number;
	/** The day it last went out in Bristol, as YYYY-MM-DD, or null if it's never been rented. */
	lastRentedDate: string | null;
	/** As YYYY-MM-DD, or null if the old system didn't record it. */
	boughtDate: string | null;
	/** Such as "1.85", or null if it has none. */
	screenRatio: string | null;
	/**
	 * What Staff wrote about it, newest first, then imported notes whose date isn't known. Every
	 * note, whatever expiry date it was imported with.
	 */
	notes: Note[];
	/** Whether it can be removed as a Copy added by mistake: it has no Rentals and no notes. */
	removable: boolean;
	/** Every Copy state, in the order Staff pick from. */
	copyStates: CopyStateChoice[];
};

/** A Copy state, by its code, with its description as Staff read it. */
export type CopyStateChoice = { code: CopyStateCode; description: string };

/**
 * The page of the Copy whose label is typed, found as at the counter, or null if no Copy has the
 * label.
 */
export async function copyPage(
	db: ShopStaffDatabase,
	typed: string,
): Promise<CopyPage | null> {
	const copy = await db
		.selectFrom("copy")
		.innerJoin("release", "release.id", "copy.release_id")
		.innerJoin("title", "title.title_number", "release.title_number")
		.innerJoin("format", "format.code", "release.format_code")
		.innerJoin("copy_state", "copy_state.code", "copy.copy_state_code")
		.leftJoin("shop.rental as out", (join) =>
			join.onRef("out.copy_id", "=", "copy.id").on("out.ending", "is", null),
		)
		.leftJoin("shop.member as out_member", "out_member.id", "out.member_id")
		.select([
			"copy.id",
			"copy.label",
			"copy.bought_date",
			"copy.screen_ratio",
			"copy.copy_state_code",
			"copy_state.description as copy_state",
			"title.title_number",
			"title.name as title_name",
			"format.code as format_code",
			"format.description as format_description",
			"release.rental_price_pence",
			"release.loan_period_days",
			"release.overdue_rate_pence",
			"out_member.member_number as out_member_number",
			"out_member.forenames as out_member_forenames",
			"out_member.surname as out_member_surname",
			// Due dates are days in Bristol, whatever time of day the Rental is due.
			dayInBristolOf("out.due_at").as("out_due_date"),
		])
		.where("copy.label", "=", copyLabelTyped(typed))
		.executeTakeFirst();
	if (!copy) {
		return null;
	}
	const rentals = await db
		.selectFrom("shop.rental")
		.select((eb) => [
			eb.fn.countAll<string>().as("count"),
			eb.fn.max<string | null>(dayInBristolOf("out_at")).as("last_out_date"),
		])
		.where("copy_id", "=", copy.id)
		.executeTakeFirstOrThrow();
	const states = await db
		.selectFrom("copy_state")
		.select(["code", "description"])
		.execute();
	return {
		copyLabel: copy.label,
		titleNumber: copy.title_number,
		titleName: copy.title_name,
		release: {
			format: { code: copy.format_code, description: copy.format_description },
			terms: termsOf(copy),
		},
		copyState: {
			code: copyStateCode.parse(copy.copy_state_code),
			description: copy.copy_state,
		},
		out: copyOutTo(copy),
		rentalCount: Number(rentals.count),
		lastRentedDate: rentals.last_out_date,
		boughtDate: copy.bought_date,
		screenRatio: copy.screen_ratio,
		notes: await notesAbout(db, { copy_id: copy.id }),
		removable: !(await hasHistory(db, copy.id)),
		copyStates: copyStateCode.options.flatMap((code) =>
			states
				.filter((state) => state.code === code)
				.map(({ description }) => ({ code, description })),
		),
	};
}

/** What changing a Copy's Copy state did. */
export type CopyStateChanged =
	| { changed: true }
	/**
	 * It's Out, and every Copy Out must be in stock, so it stays in stock until its Rental is
	 * returned or Never returned.
	 */
	| { changed: false; reason: "out" }
	/** No Copy has the label. */
	| { changed: false; reason: "noSuchCopy" };

/**
 * Changes the Copy state of the Copy with this label, so the catalogue matches the shelf, unless
 * it's Out and the state isn't in stock. Out is never a Copy state: a Copy is Out while it's
 * rented.
 */
export async function changeCopyState(
	db: ShopStaffDatabase,
	{ copyLabel, copyState }: { copyLabel: string; copyState: CopyStateCode },
): Promise<CopyStateChanged> {
	return await db.transaction().execute(async (trx) => {
		const copy = await lockCopy(trx, copyLabel);
		if (!copy) {
			return { changed: false, reason: "noSuchCopy" };
		}
		if (copyState !== "in_stock" && (await isOut(trx, copy.id))) {
			return { changed: false, reason: "out" };
		}
		await trx
			.updateTable("copy")
			.set({ copy_state_code: copyState })
			.where("id", "=", copy.id)
			.execute();
		return { changed: true };
	});
}

/**
 * The Copy with this label, if any, locked until the transaction ends, as the counter locks one
 * before renting it out, so it can't go out meanwhile.
 */
async function lockCopy(
	trx: ShopStaffDatabase,
	copyLabel: string,
): Promise<{ id: number } | undefined> {
	return await trx
		.selectFrom("copy")
		.select("id")
		.where("label", "=", copyLabel)
		.forUpdate()
		.executeTakeFirst();
}

/** Whether the Copy is Out: it has a Rental that hasn't ended. */
async function isOut(db: ShopStaffDatabase, copyId: number): Promise<boolean> {
	const out = await db
		.selectFrom("shop.rental")
		.select("id")
		.where("copy_id", "=", copyId)
		.where("ending", "is", null)
		.executeTakeFirst();
	return out !== undefined;
}

/** What removing a Copy did. */
export type CopyRemoved =
	| { removed: true }
	/** It has Rentals or notes, so it's kept, as history is never lost: Staff retire it instead. */
	| { removed: false; reason: "hasHistory" }
	/** No Copy has the label. */
	| { removed: false; reason: "noSuchCopy" };

/**
 * Removes the Copy with this label completely, as one added by mistake, unless it has Rentals or
 * notes.
 */
export async function removeCopy(
	db: ShopStaffDatabase,
	copyLabel: string,
): Promise<CopyRemoved> {
	return await db.transaction().execute(async (trx) => {
		const copy = await lockCopy(trx, copyLabel);
		if (!copy) {
			return { removed: false, reason: "noSuchCopy" };
		}
		if (await hasHistory(trx, copy.id)) {
			return { removed: false, reason: "hasHistory" };
		}
		await trx.deleteFrom("copy").where("id", "=", copy.id).execute();
		return { removed: true };
	});
}

/** Whether the Copy has history to keep: a Rental, Out or ended, or a note. */
async function hasHistory(
	db: ShopStaffDatabase,
	copyId: number,
): Promise<boolean> {
	const { history } = await db
		.selectNoFrom((eb) =>
			eb
				.or([
					eb.exists(
						eb
							.selectFrom("shop.rental")
							.select("id")
							.where("copy_id", "=", copyId),
					),
					eb.exists(
						eb
							.selectFrom("shop.note")
							.select("id")
							.where("copy_id", "=", copyId),
					),
				])
				.as("history"),
		)
		.executeTakeFirstOrThrow();
	return history === true;
}

/** What adding Copies did. */
export type CopiesAdded =
	/** Every one was added, with these Copy labels, in order, to write on the discs. */
	| { added: true; copyLabels: string[] }
	/** The Title has no Release in the Format, or no Title has the Title number. */
	| { added: false; reason: "noSuchRelease" }
	/**
	 * The Format's sequence has fewer labels left than Copies to add, so none was added, as no
	 * label is ever used twice.
	 */
	| { added: false; reason: "noLabelsLeft"; labelsLeft: number };

/** The Copies of a Release Staff add in one go. */
export type CopiesToAdd = {
	titleNumber: number;
	formatCode: string;
	/** How many to add. */
	count: number;
	/** As YYYY-MM-DD. */
	boughtDate: string;
	/** Such as "1.85", or null for none. */
	screenRatio: string | null;
};

/**
 * Adds Copies to the Title's Release in the Format, all or none, in stock and not Hidden, for rent
 * and not for sale, as the shop's Copies bought lately are. Each gets the next Copy label in its
 * Format's sequence.
 */
export async function addCopies(
	db: ShopStaffDatabase,
	{ titleNumber, formatCode, count, boughtDate, screenRatio }: CopiesToAdd,
): Promise<CopiesAdded> {
	return await db.transaction().execute(async (trx) => {
		// Holds the Title until these are added, so Copies added to it at the same time wait, then
		// find these labels used.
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
			return { added: false, reason: "noSuchRelease" };
		}
		// Every label with the Title number, whatever its Copy's Title or Copy state, and those of
		// Copies no longer in the catalogue that imported Rentals record, uppercased, as the
		// 1997–2001 system wrote them in lower case.
		const prefix = `${titleNumber}-%`;
		const labelsUsed = await trx
			.selectFrom("copy")
			.select("label")
			.where("label", "like", prefix)
			.union(
				trx
					.selectFrom("shop.rental")
					.select((eb) => eb.fn<string>("upper", ["copy_label"]).as("label"))
					.where((eb) => eb(eb.fn("upper", ["copy_label"]), "like", prefix)),
			)
			.execute();
		const labelsLeft = copyLabelsLeft(
			titleNumber,
			formatCode,
			labelsUsed.map(({ label }) => label),
		);
		if (labelsLeft.length < count) {
			return {
				added: false,
				reason: "noLabelsLeft",
				labelsLeft: labelsLeft.length,
			};
		}
		const copyLabels = labelsLeft.slice(0, count);
		await trx
			.insertInto("copy")
			.values(
				copyLabels.map((label) => ({
					label,
					release_id: release.id,
					copy_state_code: "in_stock",
					bought_date: boughtDate,
					bought_price_pence: null,
					supplier_invoice_reference: null,
					screen_ratio: screenRatio,
					for_rent: true,
					for_sale: false,
					hidden_from_public: false,
				})),
			)
			.execute();
		return { added: true, copyLabels };
	});
}
