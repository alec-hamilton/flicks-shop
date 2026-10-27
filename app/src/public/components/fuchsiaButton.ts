/** What every fuchsia button has: the fuchsia border and text, tinted fuchsia under the pointer. */
const fuchsia =
	"border border-fuchsia-400 text-fuchsia-400 hover:bg-hover-fuchsia";

/**
 * The old site's button, fuchsia with its pink offset shadow, as classes for a link or a button,
 * so a link that looks like a button stays a link: `className={fuchsiaButton}`.
 */
export const fuchsiaButton = `inline-flex items-center justify-center ${fuchsia} bg-fuchsia-700/5 p-3 text-center font-bold shadow-button`;

/**
 * The old site's small fuchsia button, with no shadow, for a control among others, such as
 * browse's Clear filters, a row's arrows and the header's Search button. On layer2, as the old
 * site's; a button gives it its size and layout, and another shade if it sits on another, with `cn`.
 */
export const smallFuchsiaButton = `${fuchsia} bg-layer2`;
