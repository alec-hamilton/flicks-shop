import type { ReactNode } from "react";

/**
 * A page's opening, as the old site's pages began: the heading, then the text and the buttons it
 * leads with across two-thirds of the width, with the image, if any, in the third beside them.
 * On phones the image goes under them.
 */
export function PageHeader({
	heading,
	text,
	image,
	children,
}: {
	heading: string;
	text: string;
	/** Such as a `Photo` or the `ShopIllustration`. */
	image?: ReactNode;
	children: ReactNode;
}) {
	return (
		<header>
			<h1>{heading}</h1>
			<div className="my-4 flex flex-col sm:grid sm:grid-cols-3 sm:gap-6 md:my-6">
				<div className="flex flex-col sm:col-span-2 sm:py-2">
					<p className="pb-4 sm:pb-8">{text}</p>
					<div className="mb-4 flex flex-col items-start gap-3 sm:mb-1 sm:flex-row">
						{children}
					</div>
				</div>
				{image}
			</div>
		</header>
	);
}
