/**
 * A name's leading article, as the old admin moved it: the, a, an, la, le, les, das, der, el, il,
 * un or une, followed by a space, or l' with either apostrophe, then the rest of the name.
 */
const leadingArticle =
	/^(?<article>(?:the|an?|la|les?|das|der|el|il|une?)(?=\s)|l['’])\s*(?<rest>\S.*)$/isu;

/**
 * A name as lists sort it: with its leading article, if it has one, moved to the end as typed,
 * so "The Third Man" sorts as "Third Man, The" and "L'Avventura" as "Avventura, L'".
 */
export function sortTitle(name: string): string {
	const match = leadingArticle.exec(name);
	return match?.groups ? `${match.groups.rest}, ${match.groups.article}` : name;
}
