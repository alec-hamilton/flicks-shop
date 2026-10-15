import { randomUUID } from "node:crypto";
import { type Insertable, Kysely, PostgresDialect } from "kysely";
import pg from "pg";
import { inject, onTestFinished } from "vitest";
import type { Env, ServerContext } from "#/server/context";
import type { DB } from "#/server/database.gen";
import { accessToken, fakeAccess } from "./access";
import { databaseUrl, query, templateDatabase } from "./postgres";
import { duringRequest } from "./request";

/** The time every test runs at unless it says otherwise: a Thursday afternoon in Bristol. */
export const testNow = new Date("2026-10-15T14:30:00+01:00");

/** The shop's shared Staff sign-in, which every test shop has. */
export const staffEmail = "counter@example.com";

export type RequestOptions = {
	/** When the request is made: `testNow` unless given. */
	now?: Date;
	/**
	 * The Access token the request carries: by default one for the shop's Staff sign-in, issued
	 * when the request is made. Null for none.
	 */
	accessToken?: string | null;
	/** Settings to change from the test shop's. */
	env?: Partial<Env>;
};

export type TestMember = {
	id: number;
	memberNumber: number;
};

export type TestTitle = {
	titleNumber: number;
};

export type TestCopy = {
	id: number;
	label: string;
	titleNumber: number;
};

export type TestRental = {
	id: number;
};

export type TestShop = {
	/** Adds a Member, with made-up details for every field not given. */
	member(fields?: Partial<Insertable<DB["shop.member"]>>): Promise<TestMember>;
	/** Adds a Title, with a made-up name unless given one. */
	title(fields?: Partial<Insertable<DB["title"]>>): Promise<TestTitle>;
	/**
	 * Adds a Copy of the Title's Release in the Format, adding either if missing. A new Title
	 * unless given one, a DVD unless given another Format, the Title's next DVD Copy label unless
	 * given one, and in stock unless given another Copy state. A Release it adds rents for £3 for
	 * 7 days, then £1 a day overdue, unless given other terms.
	 */
	copy(options?: {
		title?: TestTitle;
		format?: string;
		label?: string;
		/** The Copy state's code: in_stock, damaged, missing, stolen or retired. */
		state?: string;
		terms?: Partial<Insertable<DB["release"]>>;
	}): Promise<TestCopy>;
	/** Changes the terms of the Copy's Release, as Staff will on its Title's page. */
	releaseTerms(
		copy: TestCopy,
		terms: Partial<Insertable<DB["release"]>>,
	): Promise<void>;
	/** Adds a Rental of the Copy to the Member, Out unless given an ending. */
	rental(
		member: TestMember,
		copy: TestCopy,
		fields?: Partial<Insertable<DB["shop.rental"]>>,
	): Promise<TestRental>;
	/**
	 * Adds an imported Rental to the Member whose Copy, of the Title, is no longer in the catalogue,
	 * so it has only the Copy label legacy wrote. Returned, with the Title's first DVD Copy label,
	 * unless given others.
	 */
	importedRental(
		member: TestMember,
		title: TestTitle,
		fields?: Partial<Insertable<DB["shop.rental"]>>,
	): Promise<TestRental>;
	/** Adds a note about the Member or the Rental, with made-up text unless given some. */
	note(
		about: { member: TestMember } | { rental: TestRental },
		fields?: Partial<Insertable<DB["shop.note"]>>,
	): Promise<void>;
	/** Adds a Balance entry to the Member: their opening entry unless given another kind. */
	balanceEntry(
		member: TestMember,
		amountPence: number,
		fields?: Partial<Insertable<DB["shop.balance_entry"]>>,
	): Promise<void>;
	/** Adds a Staff sign-in, active unless said otherwise. */
	staff(
		email: string,
		fields?: Partial<Insertable<DB["shop.staff"]>>,
	): Promise<void>;
	/**
	 * Runs `call`, typically a Staff server function, during a request: by default signed in
	 * through Access as the shop's Staff sign-in, at `testNow`.
	 */
	call<T>(call: () => Promise<T>, options?: RequestOptions): Promise<T>;
};

let databases = 0;

/** A database of the current test's own, cloned from the migrated template, dropped when it finishes. */
export async function testDatabase(): Promise<{
	url: (role?: "postgres" | "shop_staff") => string;
}> {
	const { port } = inject("postgres");
	const name = `test_${process.pid}_${++databases}_${randomUUID().slice(0, 8)}`;
	await query(
		databaseUrl(port, "postgres"),
		`create database ${name} template ${templateDatabase}`,
	);
	onTestFinished(() =>
		query(databaseUrl(port, "postgres"), `drop database ${name} with (force)`),
	);
	return { url: (role) => databaseUrl(port, name, role) };
}

/**
 * A shop of its own for the current test: a fresh database holding nothing but the shop's Staff
 * sign-in until the test adds to it.
 */
export async function testShop(): Promise<TestShop> {
	const database = await testDatabase();
	// As postgres, so builders write rows straight to the tables, whatever the policies.
	const db = new Kysely<DB>({
		dialect: new PostgresDialect({
			pool: new pg.Pool({ connectionString: database.url(), max: 1 }),
		}),
	});
	onTestFinished(() => db.destroy());

	const access = await fakeAccess();
	const env: Env = {
		SHOP_STAFF_DB: {
			connectionString: database.url("shop_staff"),
		},
		CF_ACCESS_TEAM_DOMAIN: access.teamDomain,
		CF_ACCESS_AUD: access.audience,
	};

	let rows = 0;
	const next = () => ++rows;

	const shop: TestShop = {
		async member(fields = {}) {
			const n = next();
			const member = await db
				.insertInto("shop.member")
				.values({
					member_number: 50_000 + n,
					forenames: "Test",
					surname: `Member ${n}`,
					address: `${n} Example Street\nBristol\nBS1 1AA`,
					home_phone: null,
					work_phone: null,
					mobile_phone: `07700 900${String(n).padStart(3, "0")}`,
					email: `member${n}@example.com`,
					join_date: "2020-01-01",
					address_confirmed_date: null,
					email_confirmed_date: null,
					student_until: null,
					special_terms_pence: null,
					left_off_overdue_report: false,
					...fields,
				})
				.returning(["id", "member_number"])
				.executeTakeFirstOrThrow();
			return { id: member.id, memberNumber: member.member_number };
		},

		async title(fields = {}) {
			const n = next();
			const title = await db
				.insertInto("title")
				.values({
					title_number: 20_000 + n,
					name: `Made-Up Film ${n}`,
					second_title: null,
					sort_title: null,
					description: null,
					keywords: null,
					certification_code: null,
					year_made: 2001,
					rating: null,
					last_shown_on_tv: null,
					tmdb_id: null,
					tmdb_media_type: null,
					tmdb_poster_path: null,
					...fields,
				})
				.returning("title_number")
				.executeTakeFirstOrThrow();
			return { titleNumber: title.title_number };
		},

		async copy({
			title,
			format = "DVD",
			label,
			state = "in_stock",
			terms = {},
		} = {}) {
			const { titleNumber } = title ?? (await shop.title());
			await db
				.insertInto("format")
				.values({ code: format, description: format })
				.onConflict((conflict) => conflict.doNothing())
				.execute();
			// Every Copy state, as the transform writes them.
			await db
				.insertInto("copy_state")
				.values([
					{ code: "in_stock", description: "In stock" },
					{ code: "damaged", description: "Damaged" },
					{ code: "missing", description: "Missing" },
					{ code: "stolen", description: "Stolen" },
					{ code: "retired", description: "Retired" },
				])
				.onConflict((conflict) => conflict.doNothing())
				.execute();
			await db
				.insertInto("release")
				.values({
					title_number: titleNumber,
					format_code: format,
					rental_price_pence: 300,
					overdue_rate_pence: 100,
					loan_period_days: 7,
					running_time_minutes: null,
					...terms,
				})
				.onConflict((conflict) =>
					conflict.columns(["title_number", "format_code"]).doNothing(),
				)
				.execute();
			const release = await db
				.selectFrom("release")
				.select("id")
				.where("title_number", "=", titleNumber)
				.where("format_code", "=", format)
				.executeTakeFirstOrThrow();
			const { copies } = await db
				.selectFrom("copy")
				.innerJoin("release", "release.id", "copy.release_id")
				.select((eb) => eb.fn.countAll<string>().as("copies"))
				.where("release.title_number", "=", titleNumber)
				.executeTakeFirstOrThrow();
			const copy = await db
				.insertInto("copy")
				.values({
					label:
						label ??
						`${titleNumber}-X${String.fromCharCode(65 + Number(copies))}`,
					release_id: release.id,
					copy_state_code: state,
					bought_date: "2026-01-01",
					bought_price_pence: null,
					supplier_invoice_reference: null,
					screen_ratio: null,
					for_rent: true,
					for_sale: false,
					hidden_from_public: false,
				})
				.returning(["id", "label"])
				.executeTakeFirstOrThrow();
			return { id: copy.id, label: copy.label, titleNumber };
		},

		async releaseTerms(copy, terms) {
			await db
				.updateTable("release")
				.set(terms)
				.where("id", "=", (eb) =>
					eb
						.selectFrom("copy")
						.select("copy.release_id")
						.where("copy.id", "=", copy.id),
				)
				.execute();
		},

		async rental(member, copy, fields = {}) {
			return await db
				.insertInto("shop.rental")
				.values({
					member_id: member.id,
					title_number: copy.titleNumber,
					copy_id: copy.id,
					copy_label: null,
					out_at: new Date("2026-10-10T11:00:00+01:00"),
					due_at: new Date("2026-10-17T11:00:00+01:00"),
					returned_at: null,
					ending: null,
					rental_price_pence: 300,
					overdue_rate_pence: 100,
					provenance: "new",
					...fields,
				})
				.returning("id")
				.executeTakeFirstOrThrow();
		},

		async importedRental(member, title, fields = {}) {
			return await db
				.insertInto("shop.rental")
				.values({
					member_id: member.id,
					title_number: title.titleNumber,
					copy_id: null,
					copy_label: `${title.titleNumber}-XA`,
					out_at: new Date("2019-03-02T15:00:00Z"),
					due_at: new Date("2019-03-09T15:00:00Z"),
					returned_at: new Date("2019-03-08T11:00:00Z"),
					ending: "returned",
					rental_price_pence: 300,
					overdue_rate_pence: 100,
					provenance: "legacy_2001_onwards",
					...fields,
				})
				.returning("id")
				.executeTakeFirstOrThrow();
		},

		async note(about, fields = {}) {
			await db
				.insertInto("shop.note")
				.values({
					member_id: "member" in about ? about.member.id : null,
					rental_id: "rental" in about ? about.rental.id : null,
					copy_id: null,
					text: `Made-up note ${next()}`,
					created_at: new Date("2026-10-01T18:00:00+01:00"),
					expires_at: null,
					...fields,
				})
				.execute();
		},

		async balanceEntry(member, amountPence, fields = {}) {
			await db
				.insertInto("shop.balance_entry")
				.values({
					member_id: member.id,
					kind: "opening",
					amount_pence: amountPence,
					occurred_at: new Date("2026-10-01T18:00:00+01:00"),
					note: null,
					...fields,
				})
				.execute();
		},

		async staff(email, fields = {}) {
			await db
				.insertInto("shop.staff")
				.values({ email, name: null, active: true, ...fields })
				.execute();
		},

		async call(
			call,
			{ now = testNow, accessToken: token, env: settings = {} } = {},
		) {
			const context: ServerContext = {
				env: { ...env, ...settings },
				now: () => now,
			};
			return duringRequest(
				{
					accessToken:
						token === undefined
							? await accessToken({ email: staffEmail, issuedAt: now })
							: (token ?? undefined),
					context,
				},
				call,
			);
		},
	};

	await shop.staff(staffEmail, { name: "Shop counter" });
	return shop;
}
