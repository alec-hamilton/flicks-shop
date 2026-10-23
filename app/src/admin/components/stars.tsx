import { StarGlyph } from "#/admin/components/ui/glyphs";

/**
 * A star rating drawn as pixel stars, as the pixel font has none: `stars` black ones, then grey
 * ones up to `outOf`. Hidden from screen readers, so say the rating beside it.
 */
export function Stars({
	stars,
	outOf = stars,
}: {
	stars: number;
	outOf?: number;
}) {
	return (
		<span aria-hidden="true" className="inline-flex gap-[3px]">
			{Array.from({ length: outOf }, (_, index) => index + 1).map(
				(position) => (
					<StarGlyph
						key={position}
						scale={1.5}
						className={position <= stars ? undefined : "text-bevel-dark"}
					/>
				),
			)}
		</span>
	);
}
