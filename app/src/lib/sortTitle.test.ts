import { describe, expect, test } from "vitest";
import { sortTitle } from "./sortTitle";

describe("a name sorted", () => {
	test.each([
		["The Third Man", "Third Man, The"],
		["THE THIRD MAN", "THIRD MAN, THE"],
		["A Man Escaped", "Man Escaped, A"],
		["An American Werewolf in London", "American Werewolf in London, An"],
		["La Haine", "Haine, La"],
		["Le Samouraï", "Samouraï, Le"],
		["Les Diaboliques", "Diaboliques, Les"],
		["L'Avventura", "Avventura, L'"],
		["L’Atalante", "Atalante, L’"],
		["Das Boot", "Boot, Das"],
		["Der Untergang", "Untergang, Der"],
		["El Topo", "Topo, El"],
		["Il Postino", "Postino, Il"],
		["Un Prophète", "Prophète, Un"],
		["Une Femme est une Femme", "Femme est une Femme, Une"],
		["The  Third Man", "Third Man, The"],
	])("moves the leading article of %j to the end: %j", (name, sorted) => {
		expect(sortTitle(name)).toBe(sorted);
	});

	test.each([
		["no article", "Vertigo"],
		["a word that starts like an article", "Thelma & Louise"],
		["another word that starts like an article", "Lady Vengeance"],
		["initials that start like l'", "L.A. Confidential"],
		["an article inside it", "Night of the Hunter"],
		["nothing after its article", "The"],
	])("leaves a name with %s as it is", (_, name) => {
		expect(sortTitle(name)).toBe(name);
	});
});
