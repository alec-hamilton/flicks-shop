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
