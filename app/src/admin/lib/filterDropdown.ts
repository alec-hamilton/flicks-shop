// What a filter's drop-down holds, as Radix's Select holds a string and takes "" for nothing
// picked: pure, so the filter bar holds it and its tests run it without a page.

/** What Any is held as. */
const anyHeldAs = "any";

/** What a choice's key is held after, so none is held as Any, whatever its key, and none as "". */
const keyPrefix = "key:";

/** What a filter's drop-down holds for the choice with this key, or for Any, null. */
export function heldAs(key: string | null): string {
	return key === null ? anyHeldAs : `${keyPrefix}${key}`;
}

/** The key of the choice a filter's drop-down holds, or null for Any. */
export function chosenFrom(held: string): string | null {
	return held.startsWith(keyPrefix) ? held.slice(keyPrefix.length) : null;
}
