import { cn } from "cn";

/**
 * A Windows 98 icon from `#/admin/icons`, saved from https://win98icons.alexmeub.com, at one and a half
 * times its size as the text is, its pixels kept square: a 16-pixel one, or, `large`, a message
 * box's 32-pixel one. A 32-pixel one the site has no 16-pixel one of, such as the Catalogue menu's,
 * shows at a 16-pixel one's size, which the screen draws as well as it can. Beside what it's for,
 * so it says nothing to screen readers.
 */
function Icon({
	src,
	large = false,
	className,
}: {
	src: string;
	large?: boolean;
	className?: string;
}) {
	const size = large ? 48 : 24;
	return (
		<img
			src={src}
			alt=""
			width={size}
			height={size}
			// Sized in CSS too, as the reset's height: auto would let a flex row stretch it.
			className={cn(
				"shrink-0 [image-rendering:pixelated]",
				large ? "size-12" : "size-6",
				className,
			)}
		/>
	);
}

export { Icon };
