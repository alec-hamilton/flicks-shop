import { type KeyboardEvent, useId, useRef, useState } from "react";
import { nameMatch, startsSearch, toggled } from "./multiSelect";

/**
 * What a multi-select does, for each site to draw in its own look from a Radix popover anchored
 * on a box, with a button in it that opens the popover, and a cmdk list in the popover with a
 * search. Some of a list's choices are picked by typing a few letters of each, up to `max` of
 * them: one added goes at the end of `picked`, a key typed on the closed box starts the search,
 * and Backspace in an empty search removes the last one shown.
 */
export function useMultiSelect<Key extends string | number>({
	noun,
	picked,
	choices,
	max,
	hint,
	errors = [],
	onChange,
}: {
	/** What one choice is called, for a picked one no choice has. */
	noun: string;
	/** The keys of those picked, in the order shown. */
	picked: Key[];
	/** Each by its key, with its name as read, in the order the list shows them. */
	choices: { key: Key; name: string }[];
	/** The most that can be picked, if any. */
	max?: number;
	/** The hint shown under it, if any, which `hintId` names. */
	hint?: string;
	/** What's wrong with what's picked, shown under it, which `errorsId` names. */
	errors?: string[];
	onChange: (picked: Key[]) => void;
}) {
	const [open, setOpen] = useState(false);
	const [search, setSearch] = useState("");
	const triggerRef = useRef<HTMLButtonElement>(null);
	const searchRef = useRef<HTMLInputElement>(null);
	const triggerId = useId();
	const hintId = useId();
	const errorsId = useId();
	const byKey = new Map(choices.map((choice) => [choice.key, choice.name]));
	const full = picked.length >= (max ?? Infinity);
	const describedBy = [
		errors.length > 0 ? errorsId : null,
		hint ? hintId : null,
	]
		.filter(Boolean)
		.join(" ");

	return {
		/** For the popover's root. */
		open,
		onOpenChange(open: boolean) {
			setOpen(open);
			if (!open) {
				setSearch("");
			}
		},
		/**
		 * For the popover's content: focuses the search with the caret after what's typed, where Radix
		 * would select it, so the next letter would replace it.
		 */
		onOpenAutoFocus(event: Event) {
			event.preventDefault();
			const input = searchRef.current;
			input?.focus();
			input?.setSelectionRange(input.value.length, input.value.length);
		},
		/** For the button that opens the popover, which the box's label names. */
		trigger: {
			ref: triggerRef,
			id: triggerId,
			"aria-invalid": errors.length > 0,
			"aria-describedby": describedBy || undefined,
			onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
				if (startsSearch(event)) {
					event.preventDefault();
					setSearch(event.key);
					setOpen(true);
				}
			},
		},
		/** For the list's cmdk root. */
		filter: nameMatch,
		/**
		 * For the list's group of choices: a key that changes when the search empties, so the list
		 * goes back to its own order, as cmdk moves the best matches up while searching and leaves
		 * them there.
		 */
		listKey: search === "" ? "all" : "matching",
		/** For the list's search. */
		search: {
			ref: searchRef,
			value: search,
			onValueChange: setSearch,
			onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
				if (event.key === "Backspace" && search === "" && picked.length > 0) {
					onChange(picked.slice(0, -1));
				}
			},
		},
		hintId,
		errorsId,
		/** Whether as many are picked as can be, so only those picked can be chosen in the list. */
		full,
		/** A choice's name, or Unknown and the noun for one no choice has. */
		name(key: Key): string {
			return byKey.get(key) ?? `Unknown ${noun}`;
		},
		isPicked(key: Key): boolean {
			return picked.includes(key);
		},
		/** Picks or unpicks a choice from the list, clearing the search. */
		toggle(key: Key) {
			onChange(toggled(picked, key, max));
			setSearch("");
		},
		/** Unpicks one from the box, keeping the focus there. */
		remove(key: Key) {
			onChange(picked.filter((other) => other !== key));
			triggerRef.current?.focus();
		},
	};
}
