import { cn } from "cn";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { LuArrowLeft, LuArrowRight } from "react-icons/lu";
import { type RowArrows, rowArrows } from "../lib/rowArrows";
import { smallFuchsiaButton } from "./fuchsiaButton";
import { type CardTitle, cardColumns, PosterCard } from "./posterCard";
import { SectionPanel } from "./sectionPanel";

/**
 * A section of a page that shows Titles as a row of poster cards scrolling sideways, as many to
 * a view as the poster grid has across, under its heading and whatever `children` lead into it.
 * The row is the browser's own scrolling, snapping to a card, so it moves by touch, trackpad and
 * keyboard without JavaScript. With it, the arrows at the section's top right move it on or back
 * by a view, each disabled at its end, and jump rather than glide for a visitor who prefers
 * reduced motion.
 */
export function PosterRow({
	heading,
	titles,
	className,
	children,
}: {
	heading: string;
	titles: CardTitle[];
	className?: string;
	children?: ReactNode;
}) {
	const headingId = useId();
	const rowId = useId();
	const row = useRef<HTMLUListElement>(null);
	// Until the row is measured, as without JavaScript, the arrows can't move it.
	const [arrows, setArrows] = useState<RowArrows>({
		back: false,
		forward: false,
	});

	useEffect(() => {
		const list = row.current;
		if (!list) {
			return;
		}
		const measure = () => {
			const measured = rowArrows(list);
			setArrows((current) =>
				current.back === measured.back && current.forward === measured.forward
					? current
					: measured,
			);
		};
		measure();
		list.addEventListener("scroll", measure, { passive: true });
		const resizes = new ResizeObserver(measure);
		resizes.observe(list);
		return () => {
			list.removeEventListener("scroll", measure);
			resizes.disconnect();
		};
	}, []);

	function scrollBy(views: 1 | -1) {
		const list = row.current;
		// Gliding or jumping as the list's own scroll-behavior says.
		list?.scrollBy({ left: views * list.clientWidth });
	}

	return (
		<SectionPanel aria-labelledby={headingId} className={className}>
			<div className="flex items-center justify-between gap-4 pb-4 md:pb-6">
				<h2 id={headingId}>{heading}</h2>
				<div className="flex shrink-0 gap-2">
					<RowArrow
						label={`Scroll ${heading} left`}
						rowId={rowId}
						enabled={arrows.back}
						onClick={() => scrollBy(-1)}
					>
						<LuArrowLeft aria-hidden className="size-4" />
					</RowArrow>
					<RowArrow
						label={`Scroll ${heading} right`}
						rowId={rowId}
						enabled={arrows.forward}
						onClick={() => scrollBy(1)}
					>
						<LuArrowRight aria-hidden className="size-4" />
					</RowArrow>
				</div>
			</div>
			{children}
			<ul
				id={rowId}
				ref={row}
				className={cn(
					"grid grid-flow-col overflow-x-auto overscroll-x-contain motion-safe:scroll-smooth",
					"snap-x snap-mandatory",
					// Room inside the scrolling edge for a focused card's ring, which it would otherwise
					// clip, and between the cards and a scrollbar under them.
					"-mx-1 -mt-1 scroll-px-1 px-1 pt-1 pb-2",
					"[scrollbar-color:var(--color-foreground)_transparent] [scrollbar-width:thin]",
					cardColumns.row,
				)}
			>
				{titles.map((title) => (
					<li key={title.titleNumber} className="snap-start">
						<PosterCard title={title} />
					</li>
				))}
			</ul>
		</SectionPanel>
	);
}

/**
 * One of a row's arrows: a small fuchsia-bordered square. Disabled, it stays focusable, so a
 * keyboard user pressing it to the row's end keeps their place.
 */
function RowArrow({
	label,
	rowId,
	enabled,
	onClick,
	children,
}: {
	label: string;
	rowId: string;
	enabled: boolean;
	onClick: () => void;
	children: ReactNode;
}) {
	return (
		<button
			type="button"
			aria-label={label}
			aria-controls={rowId}
			aria-disabled={!enabled}
			onClick={enabled ? onClick : undefined}
			className={cn(
				smallFuchsiaButton,
				"flex size-8 items-center justify-center",
				!enabled && "cursor-default opacity-50 hover:bg-layer2",
			)}
		>
			{children}
		</button>
	);
}
