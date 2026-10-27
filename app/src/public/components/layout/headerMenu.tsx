import { Link } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronIcon } from "../icons";
import { box } from "./box";
import { useClosesOnEscape, useClosesOnNavigation } from "./menuClosing";
import type { Page } from "./pages";

/**
 * One of the header's menus, Rentals or About: a button that shows its pages under it and hides
 * them again. It closes when a page opens, on Escape, on a click anywhere else, and when the focus
 * moves on past it.
 */
export function HeaderMenu({ name, links }: { name: string; links: Page[] }) {
	const [open, setOpen] = useState(false);
	const menu = useRef<HTMLLIElement>(null);
	const button = useRef<HTMLButtonElement>(null);
	const panelId = useId();

	useClosesOnNavigation(() => setOpen(false));
	useClosesOnEscape(open, setOpen, button);

	useEffect(() => {
		if (!open) {
			return;
		}
		function closeOnClickElsewhere(event: PointerEvent) {
			if (!menu.current?.contains(event.target as Node)) {
				setOpen(false);
			}
		}
		document.addEventListener("pointerdown", closeOnClickElsewhere);
		return () =>
			document.removeEventListener("pointerdown", closeOnClickElsewhere);
	}, [open]);

	return (
		<li
			ref={menu}
			className="relative flex"
			onBlur={(event) => {
				// A click on nothing in particular moves the focus nowhere, and leaves the menu open.
				if (
					event.relatedTarget &&
					!event.currentTarget.contains(event.relatedTarget)
				) {
					setOpen(false);
				}
			}}
		>
			<button
				ref={button}
				type="button"
				aria-expanded={open}
				aria-controls={panelId}
				onClick={() => setOpen(!open)}
				className={`${box} font-bold`}
			>
				<span className="flex items-center self-stretch px-4">{name}</span>
				<span className="flex items-center self-stretch border-l px-1">
					<ChevronIcon />
				</span>
			</button>
			<div
				id={panelId}
				hidden={!open}
				className="absolute top-full left-0 mt-1 w-60 border bg-background p-3"
			>
				<ul className="flex flex-col gap-2">
					{links.map(({ to, name }) => (
						<li key={to} className="flex">
							<Link
								to={to}
								onClick={() => setOpen(false)}
								className={`${box} w-full justify-center p-3 font-bold`}
							>
								{name}
							</Link>
						</li>
					))}
				</ul>
			</div>
		</li>
	);
}
