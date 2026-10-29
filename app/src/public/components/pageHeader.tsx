import { cn } from "cn";
import type { ReactNode } from "react";
import { Photo, type SiteImage } from "./images";
import { sectionInset } from "./sectionPanel";

/**
 * A page's opening: the heading, the text and the buttons it leads with across two-thirds of the
 * width, with the image, if any, in the third beside them, as tall as they are, its top level with
 * the heading's. On phones the image goes under them, at its own shape. Set in as far as the text
 * in the page's section panels, so its text lines up with theirs.
 */
export function PageHeader({
	heading,
	text,
	image,
	children,
}: {
	heading: string;
	text: string;
	/** In view as the page opens, so fetched first. */
	image?: SiteImage;
	children: ReactNode;
}) {
	return (
		<header
			className={cn(
				sectionInset,
				"flex flex-col gap-4 sm:grid sm:grid-cols-3 sm:gap-6",
			)}
		>
			<div className="flex flex-col sm:col-span-2">
				<h1>{heading}</h1>
				<p className="mt-4 pb-4 sm:pb-8 md:mt-6">{text}</p>
				{/* Room under the buttons for their shadow, which the image beside them reaches. */}
				<div className="flex flex-col items-start gap-3 sm:mb-1 sm:flex-row">
					{children}
				</div>
			</div>
			{image ? <Photo image={image} fill fetchPriority="high" /> : null}
		</header>
	);
}
