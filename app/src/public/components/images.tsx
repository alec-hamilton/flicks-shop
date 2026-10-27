import { cn } from "cn";
import type { ComponentProps } from "react";
import bettyBlueFile from "../images/betty-blue.webp";
import insideTheShopFile from "../images/inside-the-shop.webp";
import kinoFile from "../images/kino.webp";
import shopIllustrationFile from "../images/shop-illustration.webp";
import videodromeFile from "../images/videodrome.webp";

/**
 * One of the old site's images, with the alt text the old site gave it and its size in pixels, so
 * it takes its place before it loads. Each was resized once to about twice its widest use, a page
 * header's image column at the page's full width (about 394px), and compressed. The square photos
 * are the old site's crops, until the shop supplies the originals.
 */
export type SiteImage = {
	src: string;
	alt: string;
	width: number;
	height: number;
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
	width: 800,
	height: 800,
};

/** The Videodrome, beside its section on the Cinemas page. */
export const videodrome: SiteImage = {
	src: videodromeFile,
	alt: "Cinema auditorium in the theme of VHS",
	width: 800,
	height: 800,
};

/** The Videodrome beside the home page's Our cinemas, where the old site described it its own way. */
export const videodromeOnHome: SiteImage = {
	...videodrome,
	alt: "Cinema auditorium in the style of VHS",
};

/** The inside of the shop, on Rent locally. */
export const insideTheShop: SiteImage = {
	src: insideTheShopFile,
	alt: "Inside the 20th century flicks shop",
	width: 800,
	height: 800,
};

/** Jim'll Paint It's illustration, shown only with its credit, by `ShopIllustration`. */
const shopIllustration: SiteImage = {
	src: shopIllustrationFile,
	alt: "Cartoon illustration of a movie shop",
	width: 800,
	height: 800,
};

/**
 * One of the old site's images, bordered as it was, at its own shape and as wide as it fits, up
 * to its own width. Other attributes, such as `loading`, pass through.
 */
export function Photo({
	image,
	className,
	...props
}: { image: SiteImage } & Omit<
	ComponentProps<"img">,
	"src" | "alt" | "width" | "height"
>) {
	return (
		<img
			src={image.src}
			alt={image.alt}
			width={image.width}
			height={image.height}
			className={cn("self-start border", className)}
			{...props}
		/>
	);
}

/**
 * Jim'll Paint It's illustration of the shop with its credit, a link to the artist, under it: the
 * two go together wherever the illustration does.
 */
export function ShopIllustration() {
	return (
		<figure className="flex flex-col">
			<Photo image={shopIllustration} />
			<figcaption className="text-xs">
				<a href="https://jimll.co.uk/">© Jim’ll Paint It</a>
			</figcaption>
		</figure>
	);
}
