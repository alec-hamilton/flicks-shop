/**
 * The Format families, in the order the Format family filter lists them: the Formats a customer
 * asks for by one name, by code, each family by the key the Titles page's address holds it by.
 * Blu-ray covers Blu-ray 3D but not 4K, which a Blu-ray player can't play. A Format none holds
 * is a family of its own, after these.
 */
export const formatFamilies = [
	{ key: "dvd", name: "DVD", formats: ["DVD"] },
	{ key: "blu-ray", name: "Blu-ray", formats: ["BR", "3D"] },
	{ key: "vhs", name: "VHS", formats: ["VHS", "VHO", "VHW", "VHD"] },
	{ key: "4k", name: "4K", formats: ["4K"] },
	{ key: "laserdisc", name: "Laserdisc", formats: ["LD"] },
	{ key: "digital-copy", name: "Digital Copy", formats: ["FDA"] },
	{ key: "for-sale", name: "For Sale", formats: ["FOO"] },
] as const;

/** Whether one of the Format families holds the Format with this code. */
export function inAFormatFamily(formatCode: string): boolean {
	return formatFamilies.some((family) =>
		family.formats.some((format) => format === formatCode),
	);
}

/**
 * The codes of the Formats in the Format family with this key. A Format none of the families
 * holds is a family of its own, keyed by its code, so that code gives itself. A Format one of them
 * holds isn't, so its code gives none.
 */
export function formatsInFamily(key: string): string[] {
	const family = formatFamilies.find((family) => family.key === key);
	if (family) {
		return [...family.formats];
	}
	return inAFormatFamily(key) ? [] : [key];
}
