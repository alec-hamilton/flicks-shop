import type { StagingRow } from "../staging";

/**
 * Synthetic legacy rows, shaped like the `legacy` staging tables. Nothing here comes from a
 * real backup.
 */

export function legacyCertification(
  certificationid: string,
  description: string | null = certificationid.trim()
): StagingRow {
  return { certificationid, description };
}

export const legacyCertifications: StagingRow[] = [
  legacyCertification("U"),
  legacyCertification("PG"),
  legacyCertification("15"),
  legacyCertification("18"),
];

export function legacyTitle(row: StagingRow & { titleid: number }): StagingRow {
  return {
    title1: "THE THIRD MAN",
    title2: null,
    titlealpha: "THIRD MAN, THE",
    description:
      "Holly Martins arrives in post-war Vienna to find his friend dead.",
    keywords: "noir vienna",
    certificationid: "PG",
    yearmade: "1949-01-01 00:00:00",
    lastontv: null,
    rating: 5,
    ...row,
  };
}

export function legacyFormat(
  formatid: string,
  description: string | null = formatid.trim()
): StagingRow {
  return { formatid, description };
}

export const legacyFormats: StagingRow[] = [
  legacyFormat("DVD", "DVD Only"),
  legacyFormat("BR", "Blu-Ray"),
  legacyFormat("VHS", "VHS Format"),
];

export function legacyRelease(
  row: StagingRow & { releaseid: number; titleid: number }
): StagingRow {
  return {
    formatid: "DVD",
    rental: 3,
    overdue: 1,
    defaultrentalperiod: 7,
    runningtime: 104,
    ...row,
  };
}

export function legacyStatus(
  statusid: string,
  description: string | null = statusid.trim()
): StagingRow {
  return { statusid, description };
}

/** Each status code the old system uses, described as the spec names them. */
export const legacyStatuses: StagingRow[] = [
  legacyStatus("OK", "OK"),
  legacyStatus("CK", "To be checked"),
  legacyStatus("RE", "To be replaced"),
  legacyStatus("RO", "Replacement ordered"),
  legacyStatus("RP", "Repairs"),
  legacyStatus("SL", "Search list"),
  legacyStatus("DA", "Damaged"),
  legacyStatus("XX", "Unclassified"),
];

/** A legacy Copy (`Item`), in stock in the main store unless the row says otherwise. */
export function legacyItem(
  row: StagingRow & { itemid: string; releaseid: number }
): StagingRow {
  return {
    boughtdate: "2005-09-15 00:00:00",
    boughtprice: 12.99,
    statusid: "OK",
    locationid: "MA",
    homeid: "MA",
    forsale: false,
    forrent: true,
    timecode: false,
    invoice: "INV-0042",
    screenratio: 1.85,
    ...row,
  };
}

export function legacyLanguage(
  languageid: string,
  description: string | null = languageid.trim()
): StagingRow {
  return { languageid, description };
}

/** Languages under their legacy codes, in which English is GB. */
export const legacyLanguages: StagingRow[] = [
  legacyLanguage("GB", "English"),
  legacyLanguage("FR", "French"),
  legacyLanguage("GE", "German"),
  legacyLanguage("JA", "Japanese"),
  legacyLanguage("ES", "Spanish"),
];

/** A legacy Language row (`Spoken`): a Language legacy records against a Release, main or not. */
export function legacySpoken(
  id: number,
  releaseid: number | null,
  languageid: string | null,
  isprimary: boolean | null = true
): StagingRow {
  return { id, releaseid, languageid, isprimary };
}

/** A legacy Category, shown in browse and not a staff favourite unless the row says otherwise. */
export function legacyCategory(
  categoryid: string,
  description: string | null = categoryid.trim(),
  row: StagingRow = {}
): StagingRow {
  return { categoryid, description, display: 1, stafffave: false, ...row };
}

/** Categories under their legacy codes, with the adult one the old system hides from browse. */
export const legacyCategories: StagingRow[] = [
  legacyCategory("AA ", "Action/Adventure"),
  legacyCategory("AH ", "Art House", { stafffave: null }),
  legacyCategory("DR", "Drama"),
  legacyCategory("WA", "War"),
  legacyCategory("SC ", "Soft Core", { display: 0 }),
];

/** A row of the legacy category backup (`Category_poo`), which holds old Category descriptions. */
export function legacyCategoryBackup(
  categoryid: string,
  description: string | null
): StagingRow {
  return { categoryid, description };
}

/** A legacy Title–Category link (`TitleCategory`), at its place in the Title's order. */
export function legacyTitleCategory(
  id: number,
  titleid: number | null,
  categoryid: string | null,
  categoryrank: number | null = null
): StagingRow {
  return { id, titleid, categoryid, categoryrank };
}

/** The legacy Setting listing the adult category codes, comma-separated. */
export function legacyAdultCategoryList(value: string): StagingRow {
  return { id: "PornCategoryList", value };
}

export function legacyCountry(
  countryid: string,
  description: string | null = countryid.trim()
): StagingRow {
  return { countryid, description };
}

/** Countries under their legacy codes, which aren't ISO codes: Japan is JA. */
export const legacyCountries: StagingRow[] = [
  legacyCountry("GB", "BRITAIN"),
  legacyCountry("FR", "FRANCE"),
  legacyCountry("JA", "JAPAN"),
  legacyCountry("US", "AMERICA"),
  legacyCountry("CY", "WALES"),
];

/** A legacy Title–Country link (`Nationality`). */
export function legacyNationality(
  id: number,
  titleid: number | null,
  countryid: string | null
): StagingRow {
  return { id, titleid, countryid };
}

/**
 * A legacy Role, with the verbs that head a person's Titles in it (`TitleVerb`) and a Title's
 * people in it (`PersonVerb`).
 */
export function legacyRole(
  roleid: number,
  description: string | null,
  titleverb: string | null = null,
  personverb: string | null = null
): StagingRow {
  return { roleid, description, titleverb, personverb };
}

/** Roles under their legacy IDs. Like the October 2026 backup, there is no Role 3 or 12. */
export const legacyRoles: StagingRow[] = [
  legacyRole(1, "Director", "Director of", "Directed by"),
  legacyRole(2, "Star", "Starred in", "Starring"),
  legacyRole(4, "Producer", "Producer of", "Produced by"),
  legacyRole(8, "Screenplay", "Screenplay", "Screenplay"),
];

/** A legacy person, with no pseudonyms or biography unless the row says otherwise. */
export function legacyPerson(
  personid: number,
  forenames: string | null,
  surname: string | null,
  row: StagingRow = {}
): StagingRow {
  return {
    personid,
    forenames,
    surname,
    pseudonyms: null,
    description: null,
    ...row,
  };
}

/**
 * A legacy credit (`TitlePerson`): a person credited on a Title in a Role, at its place in the
 * Title's billing (`Rank`).
 */
export function legacyTitlePerson(
  id: number,
  titleid: number | null,
  personid: number | null,
  roleid: number | null,
  rank: number | null = 1,
  rolename: string | null = null
): StagingRow {
  return { id, titleid, personid, roleid, rank, rolename };
}

/** A legacy Rental as popularity stages it: the Copy label it was of and when it went out. */
export function legacyRental(
  itemid: string | null,
  outdate: string | null = "2012-03-02 00:00:00"
): StagingRow {
  return { itemid, outdate };
}

/**
 * A legacy Rental from 2001 onwards as the member half stages it: Holly Martins's (Member 1042),
 * out for a week at £3 with an overdue rate of £1 a day and returned three days later, unless the
 * row says otherwise. Times are the shop's local time, as legacy records them.
 */
export function legacyMemberRental(
  row: StagingRow & { rentalid: number; itemid: string | null }
): StagingRow {
  return {
    memberid: 1042,
    outdate: "2012-03-02 14:30:00",
    duedate: "2012-03-09 00:00:00",
    indate: "2012-03-05 11:15:00",
    rentalcost: 3,
    overduecost: 1,
    ...row,
  };
}

/** A Copy label in the legacy Copy audit log (`ItemAudit`). */
export function legacyItemAudit(itemid: string): StagingRow {
  return { itemid };
}

/**
 * A Rental from the 1997–2001 system (`dbo.Rent`), reduced to the Title number and Copy label
 * rented and the day it went out, which that system counted from 31 December 1967.
 */
export function legacyRent(
  movie_number: string | null,
  tape_number: string | null = movie_number && `${movie_number.trim()}-A`,
  date_hired: number | null = 11689
): StagingRow {
  return { movie_number, tape_number, date_hired };
}

/**
 * A Rental from the 1997–2001 system (`dbo.Rent`) as the member half stages it: Holly Martins's
 * (legacy member ID 1042) Copy 1234-A of The Third Man (Title number 1234), out on 1 January 2000
 * and returned three days later, unless the row says otherwise. That system counted days from
 * 31 December 1967 and recorded no times.
 */
export function legacyMemberRent(row: StagingRow & { rental: number }): StagingRow {
  return {
    member_number: "1042",
    tape_number: "1234-A",
    movie_number: "1234",
    date_hired: 11689,
    date_returned: 11692,
    ...row,
  };
}

/**
 * A legacy note (`Note`) about the Member Holly Martins (1042), linked to no Rental (0) or Copy,
 * written on 2 March 2012 with no expiry, unless the row says otherwise. Times are the shop's
 * local time, as legacy records them.
 */
export function legacyNote(row: StagingRow & { noteid: number }): StagingRow {
  return {
    createdate: "2012-03-02 14:31:00",
    expiredate: null,
    memberid: 1042,
    rentalid: 0,
    itemid: null,
    notes: "Prefers subtitles to dubbing",
    ...row,
  };
}

/** A film of the 1997–2001 system (`dbo.Movie`): its Title number and name. */
export function legacyMovie(movie_number: string, title: string | null): StagingRow {
  return { movie_number, title };
}

/**
 * A legacy Member, Holly Martins, whose Member number (`CardId`) is their ID, with no Special
 * terms and on the overdue report, unless the row says otherwise. The phone numbers are in Ofcom's drama ranges.
 */
export function legacyMember(row: StagingRow & { memberid: number }): StagingRow {
  return {
    cardid: row.memberid,
    forenames: "Holly",
    surname: "Martins",
    address: "Flat 2\r\n15 Stadtpark Road\r\nBristol",
    hometel: "0117 496 0123",
    worktel: null,
    mobile: "07700 900123",
    email: "holly.martins@example.com",
    joindate: "1999-04-01 00:00:00",
    addrdate: "2024-05-12 14:30:00",
    emaildate: null,
    studentdate: null,
    specterms: -1,
    showoverdues: 1,
    balance: 0,
    ...row,
  };
}

/*
 * Synthetic rows from the retiring website database, shaped like the `website` staging tables.
 * Nothing here comes from the real website.
 */

/** A website title: its title ID, its name and the TMDB poster path it was given, if any. */
export function websiteTitle(
  id: number,
  title: string,
  tmdb_image_path: string | null = null
): StagingRow {
  return { id, title, tmdb_image_path };
}

/** A website News item, with no button unless the row says otherwise. */
export function websiteNews(row: StagingRow & { id: number }): StagingRow {
  return {
    title: "Open late on Fridays",
    content: "We're now open until 10pm every Friday.",
    button_title: null,
    button_link: null,
    created_at: "2025-03-25T06:39:23.884Z",
    updated_at: "2025-03-25T06:39:23.884Z",
    ...row,
  };
}

/** A website Featured item: a text blurb. */
export function websiteFeatured(
  id: number,
  description: string | null
): StagingRow {
  return {
    id,
    description,
    created_at: "2025-03-25T06:39:23.884Z",
    updated_at: "2025-07-24T00:44:22.880Z",
  };
}

/** A website Language and its ISO 639-1 code. */
export function websiteLanguage(
  id: number,
  language: string,
  iso639_1: string | null
): StagingRow {
  return { id, language, iso639_1 };
}

/** A website Country (`nationalities`) and its ISO 3166-1 code. */
export function websiteNationality(
  id: number,
  country: string,
  iso3166_1: string | null
): StagingRow {
  return { id, country, iso3166_1 };
}
