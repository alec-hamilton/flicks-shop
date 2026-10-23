import type * as React from "react";

/**
 * The small black glyphs Windows 95 draws on its controls, as pixel drawings: "#" is a filled
 * pixel. Each is drawn at twice its size, as the bevels are.
 */
function pixelPath(rows: readonly string[], ink = "#"): string {
	return rows
		.flatMap((row, y) =>
			[...row].map((pixel, x) => (pixel === ink ? `M${x} ${y}h1v1h-1z` : "")),
		)
		.join("");
}

function Glyph({
	rows,
	scale = 2,
	...props
}: React.ComponentProps<"svg"> & { rows: readonly string[]; scale?: number }) {
	const width = Math.max(...rows.map((row) => row.length));
	const height = rows.length;
	return (
		<svg
			aria-hidden="true"
			width={width * scale}
			height={height * scale}
			viewBox={`0 0 ${width} ${height}`}
			shapeRendering="crispEdges"
			fill="currentColor"
			{...props}
		>
			<path d={pixelPath(rows)} />
		</svg>
	);
}

type GlyphProps = Omit<React.ComponentProps<typeof Glyph>, "rows">;

const ARROW_DOWN = ["#######", ".#####.", "..###..", "...#..."];
const ARROW_UP = [...ARROW_DOWN].reverse();
const ARROW_LEFT = ["...#", "..##", ".###", "####", ".###", "..##", "...#"];
const ARROW_RIGHT = ARROW_LEFT.map((row) => [...row].reverse().join(""));
const CHECK = [
	"......#",
	".....##",
	"#...###",
	"##.###.",
	"#####..",
	".###...",
	"..#....",
];
const CLOSE = [
	"##....##",
	".##..##.",
	"..####..",
	"...##...",
	"..####..",
	".##..##.",
	"##....##",
];
const MINIMISE = [
	"......",
	"......",
	"......",
	"......",
	"......",
	"######",
	"######",
];
const MAXIMISE = [
	"#########",
	"#########",
	"#.......#",
	"#.......#",
	"#.......#",
	"#.......#",
	"#.......#",
	"#########",
];

const STAR = [
	"....#....",
	"....#....",
	"...###...",
	"#########",
	".#######.",
	"..#####..",
	"..#####..",
	".##...##.",
	".#.....#.",
];

/** A select's or a combo box's arrow. */
function ArrowDownGlyph(props: GlyphProps) {
	return <Glyph rows={ARROW_DOWN} {...props} />;
}

function ArrowUpGlyph(props: GlyphProps) {
	return <Glyph rows={ARROW_UP} {...props} />;
}

/** A Previous button's arrow, as a scroll bar's left button has it. */
function ArrowLeftGlyph(props: GlyphProps) {
	return <Glyph rows={ARROW_LEFT} {...props} />;
}

/** A Next button's arrow, as a scroll bar's right button has it. */
function ArrowRightGlyph(props: GlyphProps) {
	return <Glyph rows={ARROW_RIGHT} {...props} />;
}

/** A ticked checkbox's tick, and the one beside a picked item in a list. */
function CheckGlyph(props: GlyphProps) {
	return <Glyph rows={CHECK} {...props} />;
}

/** A window's close button, and anything else that takes something away. */
function CloseGlyph(props: GlyphProps) {
	return <Glyph rows={CLOSE} {...props} />;
}

/** One star of a star rating, drawn to sit beside the pixel font's text. */
function StarGlyph(props: GlyphProps) {
	return <Glyph rows={STAR} {...props} />;
}

function MinimiseGlyph(props: GlyphProps) {
	return <Glyph rows={MINIMISE} {...props} />;
}

function MaximiseGlyph(props: GlyphProps) {
	return <Glyph rows={MAXIMISE} {...props} />;
}

// A radio button, 12 pixels across: its outer ring, inner ring and dot. Each ring is shaded dark
// above the diagonal and light below it, so the button looks sunk into the window.
const RADIO_OUTER = [
	"....####....",
	"..##....##..",
	".#........#.",
	".#........#.",
	"#..........#",
	"#..........#",
	"#..........#",
	"#..........#",
	".#........#.",
	".#........#.",
	"..##....##..",
	"....####....",
];
const RADIO_INNER = [
	"............",
	"....####....",
	"..##....##..",
	"..#......#..",
	".#........#.",
	".#........#.",
	".#........#.",
	".#........#.",
	"..#......#..",
	"..##....##..",
	"....####....",
	"............",
];
const RADIO_FACE = [
	"............",
	"............",
	"....####....",
	"...######...",
	"..########..",
	"..########..",
	"..########..",
	"..########..",
	"...######...",
	"....####....",
	"............",
	"............",
];
const RADIO_DOT = [
	"............",
	"............",
	"............",
	"............",
	".....##.....",
	"....####....",
	"....####....",
	".....##.....",
	"............",
	"............",
	"............",
	"............",
];

/** One side of a ring: the pixels above the diagonal, or those on or below it. */
function shaded(rows: readonly string[], upper: boolean): string[] {
	return rows.map((row, y) =>
		[...row]
			.map((pixel, x) => (pixel === "#" && x + y < 11 === upper ? "#" : "."))
			.join(""),
	);
}

/**
 * A radio button's circle and dot. The dot, `.radio-dot`, and the white face, `.radio-face`, are
 * for the radio button to show, hide or grey as it's picked or disabled.
 */
function RadioGlyph(props: React.ComponentProps<"svg">) {
	return (
		<svg
			aria-hidden="true"
			width={24}
			height={24}
			viewBox="0 0 12 12"
			shapeRendering="crispEdges"
			{...props}
		>
			<path
				className="radio-face"
				d={pixelPath(RADIO_FACE)}
				fill="var(--w95-canvas)"
			/>
			<path d={pixelPath(shaded(RADIO_OUTER, true))} fill="var(--w95-dark)" />
			<path
				d={pixelPath(shaded(RADIO_OUTER, false))}
				fill="var(--w95-lightest)"
			/>
			<path
				d={pixelPath(shaded(RADIO_INNER, true))}
				fill="var(--w95-darkest)"
			/>
			<path d={pixelPath(shaded(RADIO_INNER, false))} fill="var(--w95-light)" />
			<path
				className="radio-dot"
				d={pixelPath(RADIO_DOT)}
				fill="var(--w95-darkest)"
			/>
		</svg>
	);
}

export {
	ArrowDownGlyph,
	ArrowLeftGlyph,
	ArrowRightGlyph,
	ArrowUpGlyph,
	CheckGlyph,
	CloseGlyph,
	MaximiseGlyph,
	MinimiseGlyph,
	RadioGlyph,
	StarGlyph,
};
