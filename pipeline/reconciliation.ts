import type { ClientBase } from "pg";
import { isoCodeOfOldCode } from "./countries";
import { cleanSchemas, type LoadedTable } from "./load";
import type { InvalidOverride } from "./overrides";
import {
  duplicateCredits,
  reviewListPath,
  reviewLists,
  type Audience,
} from "./reviewLists";
import { staffFileSource } from "./staff";
import { allTimeRentalCount, stagingTables, type StagingTable } from "./staging";

/**
 * How one staging table's rows, or the Staff file's, were accounted for: read = written + dropped
 * + rejected.
 */
export interface TableAccounting {
  source: string;
  /**
   * The clean table its rows go to, as the staging table names it. Null for a source table with
   * no clean table.
   */
  target: string | null;
  read: number;
  written: number;
  /** Rows left out deliberately, by rule name. */
  dropped: Record<string, number>;
  /** Rows that broke a constraint, by reason. */
  rejected: Record<string, number>;
  /** read − (written + dropped + rejected). Anything but 0 fails the run. */
  difference: number;
  balanced: boolean;
}

/** A check on the clean schemas as a whole. Any failure fails the run. */
export interface HardCheck {
  name: string;
  passed: boolean;
  failures: number;
  /** Keys of the first few failing rows. */
  examples: string[];
}

/** A legacy Copy rejected because its label, trimmed and uppercased, is another Copy's. */
export interface CopyLabelCollision {
  /** The label once trimmed and uppercased. */
  label: string;
  /** The legacy label, as stored, of the Copy that was kept. */
  kept: string;
  /** The legacy label, as stored, of the Copy that was rejected. */
  rejected: string;
}

/** A review list the run wrote. */
export interface WrittenReviewList {
  /** Its path in the run's folder. */
  file: string;
  title: string;
  audience: Audience;
  rows: number;
}

/** The rental history behind the Titles' all-time rental counts. */
export interface Popularity {
  /** Rentals counted toward a Title's all-time rental count. */
  attributed: number;
  /** The same, by how they were attributed to their Title. */
  attributedBy: Record<string, number>;
  /** How many Titles have been rented at least once. */
  titlesRented: number;
  /** Rentals that couldn't be attributed to a Title in the catalogue. */
  unattributable: number;
}

/** The Categories, and how the codes of the Title–Category links matched them. */
export interface Categories {
  /**
   * Every legacy Title–Category link, written or not, by how its code matched a legacy Category's
   * old code: exactly as legacy wrote both, only once trimmed and uppercased, or not at all: a
   * deleted Category's code, whose link is dropped (ADR-0010), or no code: blank, 0 or -1.
   */
  linksMatched: Record<string, number>;
  /** The names of the adult Categories. */
  adult: string[];
}

/** The credits and Roles. */
export interface Credits {
  /**
   * Groups of legacy credits of the same person in the same Title and Role, however their
   * credits turn out.
   */
  duplicateGroupsInLegacy: number;
  /**
   * Groups of credits of the same person in the same Title and Role, once Titles and people are
   * merged, each written as one credit. The "Duplicate credits" review list lists them.
   */
  duplicateGroupsWritten: number;
  /** Roles recreated for Role IDs credits use that legacy has no Role for. */
  placeholderRoles: number;
}

/** The Languages website salvage found no ISO code for, by code. */
export interface WithoutIsoCode {
  languages: string[];
}

/** What the TMDB override file gave the Titles. */
export interface TmdbMatches {
  /** How many Titles have a TMDB film or series. */
  titlesWithMatch: number;
  /** How many Titles have a TMDB poster, from their match or the website. */
  titlesWithPoster: number;
  /** How many Titles the shop recorded no Language for took TMDB's original language. */
  languagesFromTmdb: number;
  /**
   * How many Titles with no Language were left without one, their TMDB original language
   * matching no one Language, by that original language.
   */
  unmatchedOriginalLanguages: Record<string, number>;
}

/** The Members in the member schema. */
export interface Members {
  count: number;
  /** Members whose Member number, legacy `CardId`, isn't their legacy ID. */
  memberNumberNotId: number;
  withSpecialTerms: number;
  leftOffOverdueReport: number;
  /** Members whose Balance is negative. */
  owing: number;
  /** Members whose Balance is positive. */
  inCredit: number;
  /** Members whose Balance a decision on the "Large Balances" list set in place of the legacy one. */
  balancesSetByReview: number;
}

/** The Rentals imported from the 1997–2001 system. */
export interface Pre2001Rentals {
  count: number;
  /** Rentals with no return date, so Never returned. */
  neverReturned: number;
  /**
   * Rentals that system records as returned on a day before they went out, each taken as
   * returned when it went out.
   */
  returnedBeforeOut: number;
}

/** The Rentals in the member schema. */
export interface Rentals {
  count: number;
  /** Rentals of a Copy in the catalogue. */
  withCopy: number;
  /**
   * Of those, Rentals from 2001 onwards open in legacy though they went out over a week before
   * their Copy was bought, so kept on it rather than taken as an earlier disc's.
   */
  openFromBeforeCopyBought: number;
  /**
   * Rentals from 2001 onwards of a Copy no longer in the catalogue, which take their Title from
   * its label.
   */
  withoutCopy: number;
  /**
   * Of those, Rentals of an earlier disc with the label of a Copy in the catalogue: they went out
   * over a week before that Copy was bought.
   */
  ofAnEarlierDisc: number;
  out: number;
  /** Rentals from 2001 onwards ended as Never returned. */
  neverReturned: number;
  /**
   * Rentals legacy records as returned before they went out, on the same day or an earlier one,
   * each taken as returned when it went out.
   */
  returnedBeforeOutSameDay: number;
  returnedBeforeOutEarlierDay: number;
  /** Rentals legacy records as due before they went out, each taken as due when it went out. */
  dueBeforeOut: number;
  /**
   * Rentals on the "Shelf checks" list, by what became of them: taken as returned at the as-of
   * time, kept Out or ended as Never returned.
   */
  shelfChecks: { returned: number; out: number; neverReturned: number };
  /** How many of those a decision on the list chose for, rather than the default. */
  shelfChecksReviewed: number;
  /** Rentals from the 1997–2001 system, which have no Copy and take their Title from its number. */
  pre2001: Pre2001Rentals;
}

/** The notes in the member schema, by what each is about. */
export interface Notes {
  count: number;
  onMembers: number;
  /**
   * Notes on a Member that legacy links to a Rental that wasn't written, so isn't there to take
   * them: rejected, dropped, or never in legacy.
   */
  onMembersForRentalsNotWritten: number;
  onRentals: number;
  onCopies: number;
}

export interface Reconciliation {
  command: "transform";
  startedAt: string;
  finishedAt: string;
  passed: boolean;
  tables: TableAccounting[];
  checks: HardCheck[];
  invalidOverrides: InvalidOverride[];
  copyLabelCollisions: CopyLabelCollision[];
  /** How many Titles have an in-stock Copy that isn't hidden from the public. */
  publiclyVisibleTitles: number;
  /** How many Titles have an in-stock Copy but no Language, even from TMDB. */
  inStockTitlesWithoutLanguage: number;
  popularity: Popularity;
  categories: Categories;
  credits: Credits;
  withoutIsoCode: WithoutIsoCode;
  tmdbMatches: TmdbMatches;
  members: Members;
  rentals: Rentals;
  notes: Notes;
  reviewLists: WrittenReviewList[];
}

/** A legacy Copy label as the transform normalises it: trimmed and uppercased. */
function normalisedLabel(column: string): string {
  return `upper(btrim(${column}, E' \\t\\r\\n'))`;
}

/**
 * The Copy state the mapping gives a legacy Copy, as SQL over its legacy codes. `codeColumn`
 * turns a staging column name into the SQL that reads it. Written out here again rather than
 * shared with the transform (transform/01_helpers.sql), so the checks hold the transform to the
 * mapping.
 */
function legacyCopyState(codeColumn: (name: string) => string): string {
  const [now, home, status] = ["locationid", "homeid", "statusid"].map(
    (name) => `upper(btrim(${codeColumn(name)}))`
  );
  return `case
    when 'DE' in (${now}, ${home}) then 'retired'
    when ${now} = 'MI' then 'missing'
    when ${now} = 'ST' then 'stolen'
    when ${status} in ('DA', 'RE', 'RO') or ${now} in ('DA', 'TB', 'AR') then 'damaged'
    else 'in_stock'
  end`;
}

/** The state of the legacy Copy `s`, a row of legacy.item. */
const stateOfLegacyCopy = legacyCopyState((name) => `s.${name}`);
/** The state of the legacy Copy `r` left out, a row of pipeline.rejected_row or dropped_row. */
const stateOfLeftOutCopy = legacyCopyState(
  (name) => `r.source_row->>'${name}'`
);

/**
 * The rule the transform drops a Copy record by when an old-system bug created it under a
 * Title number that was never a Title (transform/20_title.sql and 50_copy.sql). It was never a
 * disc the shop owns, so no Copy check counts it, whatever its Copy state.
 */
const createdByBugRule = "Copy record created by an old-system bug";

/** Whether the legacy Copy `s` is a record an old-system bug created. */
const createdByBug = `exists (
  select 1
    from pipeline.dropped_row d
   where d.source_table = 'legacy.item'
     and d.source_key = s.itemid
     and d.rule = '${createdByBugRule}')`;

/**
 * The rule the transform drops a legacy Title by when a reviewer merged it into another
 * (transform/20_title.sql). The merge map must record it.
 */
const mergedTitleRule = "Duplicate Title merged by a reviewer";

/** Each hard check, as a query returning the key of every failing row. */
const hardChecks = [
  {
    name: "No Title number differs from legacy except through the merge map",
    // A clean Title fails if legacy has no Title with its number and the same name, ignoring
    // case and whitespace. The merge map must record exactly the legacy Titles dropped as merged,
    // none of which is still in the catalogue.
    failingKeys: `
      select key::text
        from (
          select t.title_number as key
            from public.title t
           where not exists (
                   select 1
                     from legacy.title s
                    where s.titleid = t.title_number
                      and lower(regexp_replace(s.title1, '\\s', '', 'g'))
                        = lower(regexp_replace(t.name, '\\s', '', 'g')))
          union
          select m.old_title_number
            from public.title_merge m
           where exists (select 1 from public.title t where t.title_number = m.old_title_number)
              or not exists (
                   select 1 from pipeline.dropped_row d
                    where d.source_table = 'legacy.title'
                      and d.source_key = m.old_title_number::text
                      and d.rule = '${mergedTitleRule}')
          union
          select d.source_key::integer
            from pipeline.dropped_row d
           where d.source_table = 'legacy.title'
             and d.rule = '${mergedTitleRule}'
             and not exists (
                   select 1 from public.title_merge m
                    where m.old_title_number::text = d.source_key)
        ) failing
       order by failing.key`,
  },
  {
    name: "Every legacy Copy that isn't Retired is present with the same Copy label, under the same Title or, if it was merged, its surviving Title",
    // Its Title in legacy is its legacy Release's. The merge map names its survivor, if merged.
    failingKeys: `
      select s.itemid as key
        from legacy.item s
       where ${stateOfLegacyCopy} <> 'retired'
         and not ${createdByBug}
         and (exists (
                select 1
                  from pipeline.rejected_row r
                 where r.source_table = 'legacy.item'
                   and r.source_key = s.itemid)
              or not exists (
                select 1
                  from public.copy c
                  join public.release cr on cr.id = c.release_id
                  join legacy.release lr on lr.releaseid = s.releaseid
                  left join public.title_merge m on m.old_title_number = lr.titleid
                 where c.label = ${normalisedLabel("s.itemid")}
                   and cr.title_number = coalesce(m.surviving_title_number, lr.titleid)))
       order by s.itemid collate "C"`,
  },
  {
    name: "No in-stock Copy is rejected",
    failingKeys: `
      select r.source_key as key
        from pipeline.rejected_row r
       where r.source_table = 'legacy.item'
         and ${stateOfLeftOutCopy} = 'in_stock'
       order by r.source_key collate "C"`,
  },
  {
    name: "Copy counts per Copy state equal the counts the mapping predicts from the legacy codes",
    // Every legacy Copy is predicted except a Retired one that was rejected or dropped, which
    // loses no Copy the shop still has.
    failingKeys: `
      with predicted as (
        select copy_state, sum(n)::int as n
          from (select ${stateOfLegacyCopy} as copy_state, 1 as n
                  from legacy.item s
                 where not ${createdByBug}
                union all
                select 'retired', -1
                  from (select source_table, source_row from pipeline.rejected_row
                        union all
                        select source_table, source_row from pipeline.dropped_row
                         where rule <> '${createdByBugRule}') r
                 where r.source_table = 'legacy.item'
                   and ${stateOfLeftOutCopy} = 'retired') legacy_copy
         group by copy_state
      ),
      catalogue as (
        select copy_state_code as copy_state, count(*)::int as n
          from public.copy
         group by copy_state_code
      )
      select format('%s: %s predicted, %s in the catalogue',
                    copy_state, coalesce(p.n, 0), coalesce(c.n, 0)) as key
        from predicted p
        full join catalogue c using (copy_state)
       where coalesce(p.n, 0) <> coalesce(c.n, 0)
       order by copy_state`,
  },
  {
    name: "Every Title that has an in-stock Copy, or its surviving Title if it was merged, is present and publicly visible, unless its in-stock Copies are hidden",
    // A legacy Copy's Title is its legacy Release's, and legacy Timecode hides it. A merged
    // Title's survivor, which the merge map names, must be visible in its place.
    failingKeys: `
      select lr.titleid::text as key
        from legacy.item s
        join legacy.release lr on lr.releaseid = s.releaseid
        left join public.title_merge m on m.old_title_number = lr.titleid
       where ${stateOfLegacyCopy} = 'in_stock'
         and not coalesce(s.timecode, false)
         and not ${createdByBug}
         and not exists (
               select 1
                 from public.title_visibility v
                where v.title_number = coalesce(m.surviving_title_number, lr.titleid)
                  and v.publicly_visible)
       group by lr.titleid
       order by lr.titleid`,
  },
  {
    name: "Every Title's all-time rental count is the number of Rentals attributed to it",
    // Ties the Rentals the row accounting counts as written to the catalogue's counts.
    failingKeys: `
      select title_number::text as key
        from public.title t
        full join (
          select title_number, sum(rentals) as rentals
            from pipeline.attributed_rental
           group by title_number
        ) a using (title_number)
       where t.all_time_rental_count is distinct from coalesce(a.rentals, 0)
       order by title_number`,
  },
  {
    // Otherwise a Country added to the old system before cutover would silently cost Titles
    // their Countries (ADR-0008). A blank or placeholder code is no Country's.
    name: "Every legacy Country's code is the old code of a Country in the Country list",
    failingKeys: `
      select upper(btrim(s.countryid)) collate "C" as key
        from legacy.country s
       where upper(btrim(s.countryid)) not in ('', '0', '-1')
         and ${isoCodeOfOldCode("s.countryid")} is null
       group by 1
       order by 1`,
  },
  {
    // The database refuses such a Category, so the transform rejects it and its links, and this
    // check names it, rather than the run failing at commit (ADR-0009). Those sharing a name are
    // listed together.
    name: "Every legacy Category has a name, and no two share one ignoring case and spacing",
    failingKeys: `
      select case r.reason
               when 'Category has no name' then format('%s: no name', upper(btrim(r.source_key)))
               -- Quoted, so a difference in spacing shows.
               else format('%s: %s', upper(btrim(r.source_key)), r.source_row->'description')
             end as key
        from pipeline.rejected_row r
       where r.source_table = 'legacy.category'
         and r.reason in ('Category has no name',
                          'Category name is another Category''s, ignoring case and spacing')
       order by r.id`,
  },
  {
    // The database checks it at commit, which the transform leaves to this check, so the run
    // reports such Titles (pipeline/transform.ts). An override file can give one a Country.
    name: "Every Title has at least one Country",
    failingKeys: `
      select t.title_number::text as key
        from public.title t
       where not exists (
               select 1 from public.title_country c where c.title_number = t.title_number)
       order by t.title_number`,
  },
  {
    name: "Every legacy Member is present with the same Member number",
    // The Member number is legacy CardId.
    failingKeys: `
      select s.memberid::text as key
        from legacy.member s
       where not exists (
               select 1
                 from shop.member m
                where m.id = s.memberid
                  and m.member_number = s.cardid)
       order by s.memberid`,
  },
  {
    name: "Every Member's Balance equals their legacy Balance, in pence, or the reviewed amount in its place",
    // The legacy Balance is a float in pounds; the old system counts a missing one as 0.
    // Rounded through numeric, as the transform rounds it (transform/01_helpers.sql). A decision
    // on the "Large Balances" list replaces it.
    failingKeys: `
      select s.memberid::text as key
        from legacy.member s
        join shop.balance b on b.member_id = s.memberid
        left join pipeline.reviewed_balance r on r.member_id = s.memberid
       where b.balance_pence
             <> coalesce(r.balance_pence, round(coalesce(s.balance, 0)::numeric * 100))
       order by s.memberid`,
  },
  {
    name: "Every Rental has a Title, and every Rental with a Copy is of its Copy's Title",
    // A Copy's Title is its Release's.
    failingKeys: `
      select x.id::text as key
        from shop.rental x
        left join public.title t on t.title_number = x.title_number
        left join public.copy c on c.id = x.copy_id
        left join public.release r on r.id = c.release_id
       where t.title_number is null
          or x.copy_id is not null and r.title_number is distinct from x.title_number
       order by x.id`,
  },
  {
    name: "No Copy has two Rentals Out",
    // A Rental is Out until it ends.
    failingKeys: `
      select c.label as key
        from shop.rental x
        join public.copy c on c.id = x.copy_id
       where x.ending is null
       group by c.label
      having count(*) > 1
       order by c.label`,
  },
  {
    name: "No Rental is Out on a Copy that isn't in stock",
    failingKeys: `
      select x.id::text as key
        from shop.rental x
        left join public.copy c on c.id = x.copy_id
       where x.ending is null
         and c.copy_state_code is distinct from 'in_stock'
       order by x.id`,
  },
  {
    name: "Every legacy open Rental is Out, Never returned, or on the Shelf checks list and ended as decided there",
    // Legacy records no return for an open Rental, so one taken as returned must have been on the
    // list, for staff to check the shelf, and one on the list ends as its decision says. Those
    // left out are accounted for as dropped or rejected.
    failingKeys: `
      select x.id::text as key
        from legacy.member_rental s
        join shop.rental x on x.id = s.rentalid
        left join pipeline.shelf_check c on c.rental_id = x.id
       where s.indate is null
         and case
               when c.rental_id is null then x.ending = 'returned'
               else x.ending is distinct from nullif(c.decision, 'out')
             end
       order by x.id`,
  },
  {
    // Legacy passwords are plaintext and must never be carried over (ADR-0003).
    name: `No column in ${cleanSchemas.join(" or ")} has a name containing "password"`,
    failingKeys: `
      select format('%s.%s.%s', n.nspname, c.relname, a.attname) as key
        from pg_attribute a
        join pg_class c on c.oid = a.attrelid
        join pg_namespace n on n.oid = c.relnamespace
       where n.nspname in (${cleanSchemas.map((name) => `'${name}'`).join(", ")})
         and c.relkind in ('r', 'p', 'v', 'm', 'f')
         and a.attnum > 0
         and not a.attisdropped
         and a.attname ilike '%password%'
       order by n.nspname, c.relname, a.attnum`,
  },
  {
    // Otherwise the load leaves a database nobody can sign in to the admin of.
    name: "At least one Staff member is active",
    failingKeys: `
      select 'shop.staff has none' as key
       where not exists (select 1 from shop.staff where active)`,
  },
  {
    name: "All override files and the Staff file are valid",
    failingKeys: `
      select case
               when row_in_file is null then file
               else format('%s row %s', file, row_in_file)
             end as key
        from pipeline.invalid_override
       order by file, row_in_file nulls first, id`,
  },
];

const exampleCount = 10;

async function invalidOverrides(
  client: ClientBase
): Promise<InvalidOverride[]> {
  const { rows } = await client.query(
    `select file, row_in_file as row, problem
       from pipeline.invalid_override
      order by file, row_in_file nulls first, id`
  );
  return rows;
}

async function copyLabelCollisions(
  client: ClientBase
): Promise<CopyLabelCollision[]> {
  const { rows } = await client.query(
    `select ${normalisedLabel("r.source_key")} as label,
            kept.itemid as kept,
            r.source_key as rejected
       from pipeline.rejected_row r
       join legacy.item kept
         on ${normalisedLabel("kept.itemid")} = ${normalisedLabel("r.source_key")}
      where r.source_table = 'legacy.item'
        and r.reason = 'Duplicate Copy label once trimmed and uppercased'
        and not exists (
              select 1
                from pipeline.rejected_row x
               where x.source_table = 'legacy.item'
                 and x.source_key = kept.itemid)
      order by 1, r.source_key collate "C"`
  );
  return rows;
}

async function publiclyVisibleTitles(client: ClientBase): Promise<number> {
  const { rows } = await client.query(
    "select count(*)::int as n from public.title_visibility where publicly_visible"
  );
  return rows[0].n;
}

async function inStockTitlesWithoutLanguage(
  client: ClientBase
): Promise<number> {
  const { rows } = await client.query(
    `select count(distinct r.title_number)::int as n
       from public.copy c
       join public.release r on r.id = c.release_id
      where c.copy_state_code = 'in_stock'
        and not exists (
              select 1 from public.title_language l where l.title_number = r.title_number)`
  );
  return rows[0].n;
}

/** Every rental history table's Rentals: attributed, or left out as unattributable. */
async function popularity(
  client: ClientBase,
  tables: TableAccounting[]
): Promise<Popularity> {
  const rentalTables = tables.filter((t) => t.target === allTimeRentalCount);
  const { rows } = await client.query(
    `select attribution, sum(rentals)::int as n from pipeline.attributed_rental
      group by attribution order by attribution`
  );
  const { rows: rented } = await client.query(
    "select count(*)::int as n from public.title where all_time_rental_count > 0"
  );
  return {
    attributed: rentalTables.reduce((sum, t) => sum + t.written, 0),
    attributedBy: Object.fromEntries(rows.map((r) => [r.attribution, r.n])),
    titlesRented: rented[0].n,
    unattributable: rentalTables.reduce(
      (sum, t) => sum + total(t.dropped) + total(t.rejected),
      0
    ),
  };
}

/**
 * The rule the transform drops a legacy Title–Category link by when its code is no Category's: a
 * deleted Category's (transform/80_category.sql, ADR-0010).
 */
const deletedCategoryRule = "Category link to a deleted Category";

async function categories(client: ClientBase): Promise<Categories> {
  const { rows: matched } = await client.query(
    `select matched, count(*)::int as n
       from (
         select case
                  when exists (
                         select 1 from pipeline.dropped_row d
                          where d.source_table = 'legacy.titlecategory'
                            and d.source_key = l.id::text
                            and d.rule = $1)
                    then 3
                  -- Blank, 0 and -1 are no code, as transform/01_helpers.sql has it.
                  when coalesce(upper(btrim(l.categoryid)), '') in ('', '0', '-1') then 4
                  when exists (
                         select 1 from legacy.category x where x.categoryid = l.categoryid)
                    then 1
                  else 2
                end as rank
           from legacy.titlecategory l
       ) l
       join (values
         (1, 'exactly'),
         (2, 'once trimmed and uppercased'),
         (3, 'dropped as a deleted Category''s'),
         (4, 'with no code')
       ) as m (rank, matched) using (rank)
      group by rank, matched
      order by rank`,
    [deletedCategoryRule]
  );
  const { rows } = await client.query(
    `select coalesce(array_agg(description order by description collate "C")
                       filter (where adult), '{}') as adult
       from public.category`
  );
  return {
    linksMatched: Object.fromEntries(matched.map((r) => [r.matched, r.n])),
    adult: rows[0].adult,
  };
}

async function credits(client: ClientBase): Promise<Credits> {
  const { rows } = await client.query(
    `select (select count(*)::int
               from (select from legacy.titleperson
                      group by titleid, personid, roleid
                     having count(*) > 1) g) as "duplicateGroupsInLegacy",
            (select count(*)::int from pipeline.review_list_row where list = $1)
              as "duplicateGroupsWritten",
            (select count(*)::int from public.role where placeholder) as "placeholderRoles"`,
    [duplicateCredits.name]
  );
  return rows[0];
}

async function withoutIsoCode(client: ClientBase): Promise<WithoutIsoCode> {
  const { rows } = await client.query(
    `select coalesce(array_agg(code order by code collate "C"), '{}') as languages
       from public.language
      where iso_639_1_code is null`
  );
  return rows[0];
}

async function tmdbMatches(client: ClientBase): Promise<TmdbMatches> {
  const { rows } = await client.query(
    `select (select count(tmdb_id)::int from public.title) as "titlesWithMatch",
            (select count(tmdb_poster_path)::int from public.title) as "titlesWithPoster",
            (select count(*)::int from public.title_language where from_tmdb)
              as "languagesFromTmdb"`
  );
  const { rows: unmatched } = await client.query(
    `select original_language, count(*)::int as n from pipeline.unmatched_original_language
      group by original_language order by original_language`
  );
  return {
    ...rows[0],
    unmatchedOriginalLanguages: Object.fromEntries(
      unmatched.map((r) => [r.original_language, r.n])
    ),
  };
}

async function members(client: ClientBase): Promise<Members> {
  const { rows } = await client.query(
    `select count(*)::int as count,
            count(*) filter (where m.member_number <> m.id)::int as "memberNumberNotId",
            count(m.special_terms_pence)::int as "withSpecialTerms",
            count(*) filter (where m.left_off_overdue_report)::int as "leftOffOverdueReport",
            count(*) filter (where b.balance_pence < 0)::int as owing,
            count(*) filter (where b.balance_pence > 0)::int as "inCredit",
            (select count(*)::int from pipeline.reviewed_balance) as "balancesSetByReview"
       from shop.member m
       join shop.balance b on b.member_id = m.id`
  );
  return rows[0];
}

async function rentals(client: ClientBase): Promise<Rentals> {
  const { rows } = await client.query(
    `select count(*)::int as count,
            count(x.copy_id)::int as "withCopy",
            -- An earlier disc's, as pg_temp.of_an_earlier_disc in transform/01_helpers.sql has it.
            count(*) filter (where s.indate is null and s.outdate::date < c.bought_date - 7)::int
              as "openFromBeforeCopyBought",
            count(*) filter (where x.copy_id is null and x.provenance = 'legacy_2001_onwards')::int
              as "withoutCopy",
            -- No other Rental with no Copy has a Copy's label, which would have taken it.
            count(*) filter (where x.copy_id is null
                               and x.provenance = 'legacy_2001_onwards'
                               and exists (select 1 from public.copy labelled
                                            where labelled.label = upper(x.copy_label)))::int
              as "ofAnEarlierDisc",
            count(*) filter (where x.ending is null)::int as out,
            count(*) filter (where x.ending = 'never_returned'
                               and x.provenance = 'legacy_2001_onwards')::int as "neverReturned",
            count(*) filter (where s.indate < s.outdate and s.indate::date = s.outdate::date)::int
              as "returnedBeforeOutSameDay",
            count(*) filter (where s.indate::date < s.outdate::date)::int
              as "returnedBeforeOutEarlierDay",
            count(*) filter (where s.duedate < s.outdate)::int as "dueBeforeOut",
            (select json_build_object(
                      'returned', count(*) filter (where decision = 'returned'),
                      'out', count(*) filter (where decision = 'out'),
                      'neverReturned', count(*) filter (where decision = 'never_returned'))
               from pipeline.shelf_check) as "shelfChecks",
            (select count(*) filter (where reviewed)::int from pipeline.shelf_check)
              as "shelfChecksReviewed",
            json_build_object(
              'count', count(*) filter (where x.provenance = 'legacy_pre_2001'),
              'neverReturned', count(*) filter (where x.provenance = 'legacy_pre_2001'
                                                  and x.ending = 'never_returned'),
              -- Counted in staging, since a pre-2001 Rental doesn't keep the old system's rental
              -- ID, its primary key: those neither dropped nor rejected were written.
              'returnedBeforeOut', (
                select count(*)
                  from legacy.member_rent s
                 where s.date_returned < s.date_hired
                   and not exists (
                         select 1 from pipeline.dropped_row d
                          where d.source_table = 'legacy.member_rent'
                            and d.source_key = s.rental::text)
                   and not exists (
                         select 1 from pipeline.rejected_row r
                          where r.source_table = 'legacy.member_rent'
                            and r.source_key = s.rental::text))
            ) as "pre2001"
       from shop.rental x
       left join legacy.member_rental s
         on s.rentalid = x.id and x.provenance = 'legacy_2001_onwards'
       left join public.copy c on c.id = x.copy_id`
  );
  return rows[0];
}

async function notes(client: ClientBase): Promise<Notes> {
  const { rows } = await client.query(
    `select count(*)::int as count,
            count(n.member_id)::int as "onMembers",
            -- A written Rental of that ID would have taken it.
            count(*) filter (where n.member_id is not null and s.rentalid > 0)::int
              as "onMembersForRentalsNotWritten",
            count(n.rental_id)::int as "onRentals",
            count(n.copy_id)::int as "onCopies"
       from shop.note n
       left join legacy.note s on s.noteid = n.id`
  );
  return rows[0];
}

async function writtenReviewLists(
  client: ClientBase
): Promise<WrittenReviewList[]> {
  const { rows } = await client.query(
    "select list, count(*)::int as n from pipeline.review_list_row group by list"
  );
  const counts = new Map(rows.map((r) => [r.list, r.n]));
  return reviewLists.map((list) => ({
    file: reviewListPath(list),
    title: list.title,
    audience: list.audience,
    rows: counts.get(list.name) ?? 0,
  }));
}

async function count(client: ClientBase, table: string): Promise<number> {
  const { rows } = await client.query(
    `select count(*)::int as n from ${table}`
  );
  return rows[0].n;
}

async function countsBy(
  client: ClientBase,
  bookkeepingTable: string,
  column: string,
  source: string
): Promise<Record<string, number>> {
  const { rows } = await client.query(
    `select ${column} as key, count(*)::int as n from ${bookkeepingTable}
      where source_table = $1 group by ${column} order by ${column}`,
    [source]
  );
  return Object.fromEntries(rows.map((r) => [r.key, r.n]));
}

export function total(counts: Record<string, number>): number {
  return Object.values(counts).reduce((sum, n) => sum + n, 0);
}

/** How many of a staging table's rows went into its target: rows written, or Rentals counted. */
async function countWritten(
  client: ClientBase,
  source: string,
  { target, writtenWhere, writtenIf }: StagingTable
): Promise<number> {
  if (writtenIf) {
    return count(client, `${source} s where ${writtenIf}`);
  }
  if (target === allTimeRentalCount) {
    const { rows } = await client.query(
      `select coalesce(sum(rentals), 0)::int as n from pipeline.attributed_rental
        where source_table = $1`,
      [source]
    );
    return rows[0].n;
  }
  if (!target) {
    return 0;
  }
  const { rows } = await client.query(
    `select count(*)::int as n from ${target} where ${writtenWhere ?? "true"}`
  );
  return rows[0].n;
}

/** Accounts for the rows read from a source, given how many of them were written. */
async function accountFor(
  client: ClientBase,
  source: string,
  target: string | null,
  read: number,
  written: number
): Promise<TableAccounting> {
  const dropped = await countsBy(client, "pipeline.dropped_row", "rule", source);
  const rejected = await countsBy(
    client,
    "pipeline.rejected_row",
    "reason",
    source
  );
  const difference = read - (written + total(dropped) + total(rejected));
  return {
    source,
    target,
    read,
    written,
    dropped,
    rejected,
    difference,
    balanced: difference === 0,
  };
}

/** Accounts for every staging row, and every row of the Staff file, after a transform. */
export async function reconcile(
  client: ClientBase,
  startedAt: Date
): Promise<Reconciliation> {
  const tables: TableAccounting[] = [];
  for (const table of stagingTables) {
    const source = `${table.schema}.${table.name}`;
    tables.push(
      await accountFor(
        client,
        source,
        table.target,
        await count(client, source),
        await countWritten(client, source, table)
      )
    );
  }
  // Every Staff member comes from the Staff file.
  tables.push(
    await accountFor(
      client,
      staffFileSource,
      "shop.staff",
      await count(client, "pipeline.staff_file_row"),
      await count(client, "shop.staff")
    )
  );

  const checks: HardCheck[] = [];
  for (const { name, failingKeys } of hardChecks) {
    const { rows } = await client.query(failingKeys);
    checks.push({
      name,
      passed: rows.length === 0,
      failures: rows.length,
      examples: rows.slice(0, exampleCount).map((r) => r.key),
    });
  }

  return {
    command: "transform",
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    passed: tables.every((t) => t.balanced) && checks.every((c) => c.passed),
    tables,
    checks,
    invalidOverrides: await invalidOverrides(client),
    copyLabelCollisions: await copyLabelCollisions(client),
    publiclyVisibleTitles: await publiclyVisibleTitles(client),
    inStockTitlesWithoutLanguage: await inStockTitlesWithoutLanguage(client),
    popularity: await popularity(client, tables),
    categories: await categories(client),
    credits: await credits(client),
    withoutIsoCode: await withoutIsoCode(client),
    tmdbMatches: await tmdbMatches(client),
    members: await members(client),
    rentals: await rentals(client),
    notes: await notes(client),
    reviewLists: await writtenReviewLists(client),
  };
}

/** One clean table's row count in the target Supabase against the local clean schemas. */
export interface RowCountCheck {
  table: string;
  local: number;
  target: number;
  matched: boolean;
}

export interface LoadReconciliation {
  command: "load";
  startedAt: string;
  finishedAt: string;
  /** Where the clean schemas were loaded: host, port and database, without credentials. */
  targetDatabase: string;
  passed: boolean;
  tables: RowCountCheck[];
}

/** Checks that each table in the target Supabase holds as many rows as were loaded into it. */
export async function reconcileLoad(
  target: ClientBase,
  targetDatabase: string,
  loaded: LoadedTable[],
  startedAt: Date
): Promise<LoadReconciliation> {
  const tables: RowCountCheck[] = [];
  for (const { table, rows } of loaded) {
    const inTarget = await count(target, table);
    tables.push({
      table,
      local: rows,
      target: inTarget,
      matched: inTarget === rows,
    });
  }
  return {
    command: "load",
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    targetDatabase,
    passed: tables.every((t) => t.matched),
    tables,
  };
}
