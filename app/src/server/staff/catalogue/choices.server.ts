/** A Certification, Language, Country or Format, as Staff pick it and read it. */
export type Choice = {
	code: string;
	description: string | null;
};

/** A Category, as Staff pick it and read it: by its name. */
export type CategoryChoice = {
	id: number;
	name: string;
};

/** A choice as Staff read it, from its row. */
export function choiceFrom(row: {
	code: string;
	description: string | null;
}): Choice {
	return { code: row.code, description: row.description };
}
