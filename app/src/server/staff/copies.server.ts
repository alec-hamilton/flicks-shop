import type { ShopStaffDatabase } from "./connection.server";
import { copyLabelsLeft } from "./copyLabels";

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
