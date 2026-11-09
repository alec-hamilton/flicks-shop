import { randomUUID } from "node:crypto";
import { type Insertable, Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";
import { inject, onTestFinished } from "vitest";
import type { Env, ServerContext } from "#/admin/server/context";
import type { DB } from "#/admin/server/database.gen";
import type { TmdbClient } from "#/admin/server/tmdb";
import { accessToken, fakeAccess } from "./access";
import { backupsBucket } from "./backups";
import { type AppRole, databaseUrl, query, templateDatabase } from "./postgres";
import { duringRequest, type VisitorContext } from "./request";
import { fakeTmdb } from "./tmdb";

/** The time every test runs at unless it says otherwise: a Thursday afternoon in Bristol. */
export const testNow = new Date("2026-10-15T14:30:00+01:00");

/** The Staff sign-in every test shop has. */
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
	/** What TMDB answers the request with: by default, it finds nothing. */
	tmdb?: TmdbClient;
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

export type TestNote = {
	id: number;
};

export type TestPerson = {
	id: number;
};

export type TestCategory = {
	id: number;
};

/** What an imported Title is spoken in, in and made in: by the codes of each, but Categories by name. */
export type TestTitleLinks = {
	mainLanguage?: string;
	otherLanguages?: string[];
	/** By name, in order. */
	categories?: string[];
	/** By ISO code: Britain (GB) unless given others, as every Title is made in at least one. */
	countries?: string[];
};

export type TestShop = {
	/** The Worker's bindings and settings the shop's requests run with. */
	env: Env;
	/** Adds a Member, with made-up details for every field not given. */
	member(fields?: Partial<Insertable<DB["shop.member"]>>): Promise<TestMember>;
	/** Adds this many Members at once, each with the fields given and made-up details for the rest. */
	members(
		count: number,
		fields?: Partial<Insertable<DB["shop.member"]>>,
	): Promise<void>;
	/**
	 * Adds a Title, with a made-up name unless given one, imported unless given an added-at time,
	 * spoken in and in the Languages and Categories given, and made in Britain (GB) unless given
	 * other Countries. Adds any of those missing, and its Certification if that's missing.
	 */
	title(
		fields?: Partial<Insertable<DB["title"]>>,
		links?: TestTitleLinks,
	): Promise<TestTitle>;
	/** Records that the Title that had this Title number was merged into another, as its duplicate. */
	mergedTitle(oldTitleNumber: number, into: TestTitle): Promise<void>;
	/** Records a Title number the old system used, which no Title or merged Title has now. */
	usedTitleNumber(titleNumber: number): Promise<void>;
	/** Adds a Certification, described by its code unless given a description, unless it's there. */
	certification(code: string, description?: string | null): Promise<void>;
	/**
	 * Adds a Language, described by its code unless given a description, with no ISO 639-1 code
	 * unless given one, unless it's there.
	 */
	language(
		code: string,
		description?: string | null,
		iso6391Code?: string | null,
	): Promise<void>;
	/** Adds a Category by its name, unless one has it, and gives back the one with that name. */
	category(name: string): Promise<TestCategory>;
	/** Adds a Country under its ISO code, described by it unless given a description, unless it's there. */
	country(code: string, description?: string): Promise<void>;
	/** Adds a Format, described by its code unless given a description, unless it's there. */
	format(code: string, description?: string | null): Promise<void>;
	/**
	 * Adds a placeholder Role under this legacy Role ID, as the transform recreates one that legacy
	 * credits use but legacy has no Role for, named as given, or with no name.
	 */
	role(id: number, description: string | null): Promise<void>;
	/** Adds a Person, as imported, with a made-up name in capitals unless given one. */
	person(fields?: Partial<Insertable<DB["person"]>>): Promise<TestPerson>;
	/**
	 * Credits the Person on the Title, as imported: as its first-billed Star unless given another
	 * Role (by its legacy Role ID) or billing.
	 */
	credit(
		title: TestTitle,
		person: TestPerson,
		fields?: Partial<Insertable<DB["credit"]>>,
	): Promise<void>;
	/**
	 * Adds the Title's Release in the Format, adding the Format if missing, unless it's there. A
	 * DVD unless given another Format, renting for £3 for 7 days, then £1 a day overdue, unless
	 * given other terms.
	 */
	release(
		title: TestTitle,
		format?: string,
		terms?: Partial<Insertable<DB["release"]>>,
	): Promise<void>;
	/**
	 * Adds a Copy of the Title's Release in the Format, adding either if missing. Of a Title it
	 * adds unless given one, a DVD unless given another Format, the Title's next DVD Copy label
	 * unless given one, in stock unless given another Copy state, not Hidden unless said to be, for
	 * rent unless said not to be, bought on 1 Jan 2026 unless given another day, and with no screen
	 * ratio, purchase price or supplier invoice reference unless given one. A Release it adds rents
	 * for £3 for 7 days, then £1 a day overdue, unless given other terms.
	 */
	copy(options?: {
		title?: TestTitle;
		format?: string;
		label?: string;
		/** The Copy state's code: in_stock, damaged, missing, stolen or retired. */
		state?: string;
		hidden?: boolean;
		forRent?: boolean;
		/** As YYYY-MM-DD, or null for none. */
		boughtDate?: string | null;
		/** Such as "1.85". */
		screenRatio?: string | null;
		boughtPricePence?: number | null;
		supplierInvoiceReference?: string | null;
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
	/** Adds a note about the Member, the Rental or the Copy, with made-up text unless given some. */
	note(
		about: { member: TestMember } | { rental: TestRental } | { copy: TestCopy },
		fields?: Partial<Insertable<DB["shop.note"]>>,
	): Promise<TestNote>;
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
	 * Adds a Staff note, with made-up text unless given some, written at `testNow` unless given
	 * another time.
	 */
	staffNote(fields?: Partial<Insertable<DB["shop.staff_note"]>>): Promise<void>;
	/**
	 * Adds a News item, with made-up text and no button unless given them, created on 1 Oct 2026
	 * unless given another time.
	 */
	newsItem(fields?: Partial<Insertable<DB["news_item"]>>): Promise<void>;
	/** Adds a Featured item, with made-up text unless given some, created on 1 Oct 2026 unless given another time. */
	featuredItem(
		fields?: Partial<Insertable<DB["featured_item"]>>,
	): Promise<void>;
	/** Adds the Title to the end of the Featured Titles. */
	featuredTitle(title: TestTitle): Promise<void>;
	/**
	 * Runs `call`, typically a Staff server function, during a request: by default signed in
	 * through Access as the shop's Staff sign-in, at `testNow`.
	 */
	call<T>(call: () => Promise<T>, options?: RequestOptions): Promise<T>;
	/**
	 * Runs `call`, a public server function, as an anonymous visitor to the public website: with no
	 * Access token, on a `catalogue_reader` connection to the shop's database, as the public Worker
	 * gives it, at `testNow`.
	 */
	callAsVisitor<T>(call: () => Promise<T>): Promise<T>;
};

let databases = 0;

/** A database of the current test's own, cloned from the migrated template, dropped when it finishes. */
export async function testDatabase(): Promise<{
	url: (role?: "postgres" | AppRole) => string;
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
 * sign-in, the Copy states and the Roles until the test adds to it.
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
		BACKUPS: backupsBucket([]),
	};

	let rows = 0;
	const next = () => ++rows;

	/** A Member's row: the fields given, and made-up details for the rest. */
	const memberRow = (fields: Partial<Insertable<DB["shop.member"]>>) => {
		const n = next();
		return {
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
		};
	};

	const shop: TestShop = {
		env,

		async member(fields = {}) {
			const member = await db
				.insertInto("shop.member")
				.values(memberRow(fields))
				.returning(["id", "member_number"])
				.executeTakeFirstOrThrow();
			return { id: member.id, memberNumber: member.member_number };
		},

		async members(count, fields = {}) {
			await db
				.insertInto("shop.member")
				.values(Array.from({ length: count }, () => memberRow(fields)))
				.execute();
		},

		async title(
			fields = {},
			{
				mainLanguage,
				otherLanguages = [],
				categories = [],
				countries = ["GB"],
			} = {},
		) {
			const n = next();
			if (fields.certification_code) {
				await shop.certification(fields.certification_code);
			}
			const languages = [
				...(mainLanguage ? [[mainLanguage, true] as const] : []),
				...otherLanguages.map((code) => [code, false] as const),
			];
			for (const [code] of languages) {
				await shop.language(code);
			}
			const categoryIds: number[] = [];
			for (const name of categories) {
				categoryIds.push((await shop.category(name)).id);
			}
			for (const code of countries) {
				await shop.country(code);
			}
			// With its links in one transaction: a Title must be made in a Country when it commits.
			const titleNumber = await db.transaction().execute(async (trx) => {
				const { title_number } = await trx
					.insertInto("title")
					.values({
						title_number: 20_000 + n,
						name: `Made-Up Film ${n}`,
						alternative_title: null,
						sort_title: null,
						description: null,
						alternative_spellings: null,
						certification_code: null,
						year_made: 2001,
						rating: null,
						last_shown_on_tv: null,
						tmdb_id: null,
						tmdb_media_type: null,
						tmdb_poster_path: null,
						added_at: null,
						...fields,
					})
					.returning("title_number")
					.executeTakeFirstOrThrow();
				for (const [code, isMain] of languages) {
					await trx
						.insertInto("title_language")
						.values({
							title_number,
							language_code: code,
							is_main: isMain,
						})
						.execute();
				}
				for (const [index, categoryId] of categoryIds.entries()) {
					await trx
						.insertInto("title_category")
						.values({
							title_number,
							category_id: categoryId,
							position: index + 1,
						})
						.execute();
				}
				for (const code of countries) {
					await trx
						.insertInto("title_country")
						.values({ title_number, country_code: code })
						.execute();
				}
				return title_number;
			});
			return { titleNumber };
		},

		async mergedTitle(oldTitleNumber, into) {
			await db
				.insertInto("title_merge")
				.values({
					old_title_number: oldTitleNumber,
					surviving_title_number: into.titleNumber,
				})
				.execute();
		},

		async usedTitleNumber(titleNumber) {
			await db
				.insertInto("used_title_number")
				.values({ title_number: titleNumber })
				.execute();
		},

		async certification(code, description = code) {
			await db
				.insertInto("certification")
				.values({ code, description })
				.onConflict((conflict) => conflict.doNothing())
				.execute();
		},

		async language(code, description = code, iso6391Code = null) {
			await db
				.insertInto("language")
				.values({ code, description, iso_639_1_code: iso6391Code })
				.onConflict((conflict) => conflict.doNothing())
				.execute();
		},

		async category(name) {
			const existing = await db
				.selectFrom("category")
				.select("id")
				.where("description", "=", name)
				.executeTakeFirst();
			if (existing) {
				return existing;
			}
			return await db
				.insertInto("category")
				.values({ description: name })
				.returning("id")
				.executeTakeFirstOrThrow();
		},

		async country(code, description = code) {
			await db
				.insertInto("country")
				.values({ code, description })
				.onConflict((conflict) => conflict.doNothing())
				.execute();
		},

		async format(code, description = code) {
			await db
				.insertInto("format")
				.values({ code, description })
				.onConflict((conflict) => conflict.doNothing())
				.execute();
		},

		async role(id, description) {
			await db
				.insertInto("role")
				.values({
					id,
					description,
					title_verb: null,
					person_verb: null,
					placeholder: true,
				})
				.execute();
		},

		async person(fields = {}) {
			const n = next();
			return await db
				.insertInto("person")
				.values({
					forenames: "MADE-UP",
					surname: `PERSON ${n}`,
					pseudonyms: null,
					biography: null,
					...fields,
				})
				.returning("id")
				.executeTakeFirstOrThrow();
		},

		async credit(title, person, fields = {}) {
			await db
				.insertInto("credit")
				.values({
					title_number: title.titleNumber,
					person_id: person.id,
					role_id: 2,
					billing_order: 1,
					character_name: null,
					from_tmdb: false,
					...fields,
				})
				.execute();
		},

		async release(title, format = "DVD", terms = {}) {
			await shop.format(format);
			await db
				.insertInto("release")
				.values({
					title_number: title.titleNumber,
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
		},

		async copy({
			title,
			format = "DVD",
			label,
			state = "in_stock",
			hidden = false,
			forRent = true,
			boughtDate = "2026-01-01",
			screenRatio = null,
			boughtPricePence = null,
			supplierInvoiceReference = null,
			terms = {},
		} = {}) {
			const { titleNumber } = title ?? (await shop.title());
			await shop.release({ titleNumber }, format, terms);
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
					bought_date: boughtDate,
					bought_price_pence: boughtPricePence,
					supplier_invoice_reference: supplierInvoiceReference,
					screen_ratio: screenRatio,
					for_rent: forRent,
					for_sale: false,
					hidden_from_public: hidden,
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
			return db
				.insertInto("shop.note")
				.values({
					member_id: "member" in about ? about.member.id : null,
					rental_id: "rental" in about ? about.rental.id : null,
					copy_id: "copy" in about ? about.copy.id : null,
					text: `Made-up note ${next()}`,
					created_at: new Date("2026-10-01T18:00:00+01:00"),
					expires_at: null,
					...fields,
				})
				.returning("id")
				.executeTakeFirstOrThrow();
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

		async staffNote(fields = {}) {
			await db
				.insertInto("shop.staff_note")
				.values({
					text: `Made-up Staff note ${next()}`,
					created_at: testNow,
					...fields,
				})
				.execute();
		},

		async newsItem(fields = {}) {
			const n = next();
			await db
				.insertInto("news_item")
				.values({
					title: `Made-up news ${n}`,
					content: `Made-up news story ${n}`,
					button_title: null,
					button_link: null,
					created_at: new Date("2026-10-01T18:00:00+01:00"),
					updated_at: null,
					...fields,
				})
				.execute();
		},

		async featuredItem(fields = {}) {
			const n = next();
			await db
				.insertInto("featured_item")
				.values({
					description: `Made-up featured item ${n}`,
					created_at: new Date("2026-10-01T18:00:00+01:00"),
					updated_at: null,
					...fields,
				})
				.execute();
		},

		async featuredTitle({ titleNumber }) {
			await db
				.insertInto("featured_title")
				.values((eb) => ({
					title_number: titleNumber,
					position: eb
						.selectFrom("featured_title")
						.select(sql<number>`coalesce(max(position), 0) + 1`.as("last")),
				}))
				.execute();
		},

		async call(
			call,
			{
				now = testNow,
				accessToken: token,
				env: settings = {},
				tmdb = fakeTmdb(),
			} = {},
		) {
			const context: ServerContext = {
				env: { ...env, ...settings },
				now: () => now,
				tmdb,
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

		async callAsVisitor(call) {
			const context: VisitorContext = {
				env: {
					CATALOGUE_DB: {
						connectionString: database.url("catalogue_reader"),
					},
				},
				now: () => testNow,
			};
			return duringRequest({ context }, call);
		},
	};

	await shop.staff(staffEmail, { name: "Shop counter" });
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
		.execute();
	// Every Role, as the transform writes them from the old system's, under its Role IDs.
	await db
		.insertInto("role")
		.values(
			(
				[
					[1, "Director", "Director of", "Directed by"],
					[2, "Star", "Starred in", "Starring"],
					[4, "Producer", "Producer of", "Produced by"],
					[5, "Voice", "Voiceover in", "Voices by"],
					[6, "Film Score", "Film Score By", "Film Score By"],
					[7, "Stunts", "Stunts in", "Stunts by"],
					[8, "Screenplay", "Screenplay", "Screenplay"],
					[9, "Soundtrack", "Featured Musicians", "Featured Musicians"],
					[10, "Animator", "Animator", "Animated by"],
					[11, "Original Writer", "Original Writer", "Original Writer"],
				] as const
			).map(([id, description, title_verb, person_verb]) => ({
				id,
				description,
				title_verb,
				person_verb,
				placeholder: false,
			})),
		)
		.execute();
	return shop;
}
