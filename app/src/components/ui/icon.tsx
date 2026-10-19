import { cn } from "cn";

/**
 * A 16-pixel Windows 98 icon from `#/icons`, saved from https://win98icons.alexmeub.com, at one
 * and a half times its size as the text is, its pixels kept square. Beside a label, so it says
 * nothing to screen readers.
 */
function Icon({ src, className }: { src: string; className?: string }) {
	return (
		<img
			src={src}
			alt=""
			width={24}
			height={24}
			className={cn("shrink-0 [image-rendering:pixelated]", className)}
		/>
	);
}

export { Icon };
