/** Where a sideways row is scrolled to, in CSS pixels, as its scrolling element reports it. */
export type RowScroll = {
	scrollLeft: number;
	clientWidth: number;
	scrollWidth: number;
};

/** Which of a sideways row's two arrows can move it, and so are enabled. */
export type RowArrows = { back: boolean; forward: boolean };

/**
 * How far from an end a row counts as at it: a zoomed page scrolls by fractions of a pixel but
 * rounds the widths to whole ones, so a row at its end can report itself just short of it.
 */
const slack = 1;

/** Which of a sideways row's arrows can move it from where it's scrolled to. */
export function rowArrows({
	scrollLeft,
	clientWidth,
	scrollWidth,
}: RowScroll): RowArrows {
	return {
		back: scrollLeft >= slack,
		forward: scrollLeft + clientWidth <= scrollWidth - slack,
	};
}
