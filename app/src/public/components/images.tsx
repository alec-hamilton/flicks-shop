import { cn } from "cn";
import type { ComponentProps } from "react";
import bettyBlueFile from "../images/betty-blue.webp";
import insideTheShopFile from "../images/inside-the-shop.webp";
import kinoFile from "../images/kino.webp";
import shopIllustrationFile from "../images/shop-illustration.webp";
import videodromeFile from "../images/videodrome.webp";

/**
 * One of the site's images, with its alt text and its size in pixels, so it takes its place before
 * it loads. Each was exported once as WebP, at twice its widest use or the file's own width if that
 * is less, and compressed. The widest uses are just under 640px wide, where a page's image goes
 * under its text: a page header's image is then about 573px wide, and a cinema's photo, on the
 * Cinemas page or the home page, about 539px. So the inside of the shop and Jim'll Paint It's
 * illustration are 1146px wide and the Kino and the Videodrome 1078px, each from the shop's
 * uncropped original, and the Betty Blue still is its file's full 599px.
 */
export type SiteImage = {
	src: string;
	alt: string;
	width: number;
	height: number;
	/** Who made it, as a link to them, which `Photo` shows under it wherever it goes. */
	credit?: { text: string; href: string };
};

/** The Betty Blue still beside the home page's welcome. */
export const bettyBlue: SiteImage = {
	src: bettyBlueFile,
	alt: "Movie poster image of betty from betty blue",
	width: 599,
	height: 400,
};

/** The Kino, beside its section on the Cinemas page. */
export const kino: SiteImage = {
	src: kinoFile,
	alt: "Cinema auditorium in the style of twin peaks",
	width: 1078,
	height: 620,
};

/** The Videodrome, beside its section on the Cinemas page. */
export const videodrome: SiteImage = {
	src: videodromeFile,
	alt: "Cinema auditorium in the theme of VHS",
	width: 1078,
	height: 719,
};

/** The Videodrome beside the home page's Our cinemas, described there its own way. */
export const videodromeOnHome: SiteImage = {
	...videodrome,
	alt: "Cinema auditorium in the style of VHS",
};

/** The inside of the shop, on Rent locally. */
export const insideTheShop: SiteImage = {
	src: insideTheShopFile,
	alt: "Inside the 20th century flicks shop",
	width: 1146,
	height: 645,
};

/** Jim'll Paint It's illustration of the shop, beside the openings of the pages it's on. */
export const shopIllustration: SiteImage = {
	src: shopIllustrationFile,
	alt: "Cartoon illustration of a movie shop",
	width: 1146,
	height: 1621,
	credit: { text: "© Jim’ll Paint It", href: "https://jimll.co.uk/" },
};

/**
 * One of the site's images, bordered, with its credit under it if it has one. At its own shape and
 * as wide as it fits, up to its own width; or, to `fill` its space, from 640px as tall as the space,
 * which a grid row stretches to the height of what's beside it, and as wide as that makes it, up to
 * the space's width, cropped at its sides where it's wider, at the space's right. A portrait image,
 * which a short space would make narrow, fills at least 350px of height from 1024px, making the
 * space taller if need be. Other attributes, such as `loading`, pass through to the image.
 */
export function Photo({
	image,
	fill = false,
	className,
	...props
}: { image: SiteImage; fill?: boolean } & Omit<
	ComponentProps<"img">,
	"src" | "alt" | "width" | "height"
>) {
	const img = (
		<img
			src={image.src}
			alt={image.alt}
			width={image.width}
			height={image.height}
			className={cn(
				"self-start border",
				fill &&
					"sm:absolute sm:inset-y-0 sm:right-0 sm:h-full sm:w-auto sm:max-w-full sm:object-cover",
				className,
			)}
			{...props}
		/>
	);
	const credit = image.credit ? (
		<figcaption className={cn("text-xs", fill && "sm:self-end")}>
			<a href={image.credit.href}>{image.credit.text}</a>
		</figcaption>
	) : null;
	if (!fill && !credit) {
		return img;
	}
	const Box = credit ? "figure" : "div";
	return (
		<Box className="flex flex-col">
			{fill ? (
				// The image's space, above its credit, with the image positioned in it, so the image takes
				// the space's height rather than giving it its own.
				<div
					className={cn(
						"flex flex-col sm:relative sm:flex-1",
						image.height > image.width && "lg:min-h-[350px]",
					)}
				>
					{img}
				</div>
			) : (
				img
			)}
			{credit}
		</Box>
	);
}
