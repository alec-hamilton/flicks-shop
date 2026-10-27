import { cn } from "cn";
import { type CardTitle, cardColumns, PosterCard } from "./posterCard";

/** How many cards lead a grid, a row at its widest, whose posters load at once. */
const firstRow = 6;

/**
 * Titles as a grid of poster cards, 2 across on phones, then 3, 4 and 6, with each card's `extra`
 * line, if any, such as a Person's Role on it. Posters below the first row load as they near the
 * window.
 */
export function PosterGrid<T extends CardTitle>({
	titles,
	extra,
	className,
}: {
	titles: T[];
	extra?: (title: T) => string | null;
	className?: string;
}) {
	return (
		<ul className={cn("grid", cardColumns.grid, className)}>
			{titles.map((title, index) => (
				<li key={title.titleNumber}>
					<PosterCard
						title={title}
						extra={extra?.(title)}
						loading={index < firstRow ? "eager" : "lazy"}
					/>
				</li>
			))}
		</ul>
	);
}
