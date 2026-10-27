/** The ids of the page's two star shapes. */
const starFilled = "star-filled";
const starEmpty = "star-empty";

/**
 * The two star shapes every Star rating draws, defined once per page, which the root document
 * renders: a page of 48 ratings then carries two star paths rather than 240. They are Material
 * Design's star and star border, as the old site's were.
 */
export function StarSymbols() {
	return (
		<svg
			aria-hidden="true"
			focusable="false"
			width="0"
			height="0"
			className="absolute"
		>
			<symbol id={starFilled} viewBox="0 0 24 24">
				<path d="M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27z" />
			</symbol>
			<symbol id={starEmpty} viewBox="0 0 24 24">
				<path d="m22 9.24-7.19-.62L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.63-7.03L22 9.24zM12 15.4l-3.76 2.27 1-4.28-3.32-2.88 4.38-.38L12 6.1l1.71 4.04 4.38.38-3.32 2.88 1 4.28L12 15.4z" />
			</symbol>
		</svg>
	);
}

const outOf = [1, 2, 3, 4, 5];

/**
 * A Star rating, as five fuchsia stars filled up to the rating, each one of the page's two star
 * shapes, and named for screen readers as stars out of 5. 24px stars unless `size` says otherwise.
 */
export function Stars({
	stars,
	size = "1.5rem",
}: {
	stars: number;
	size?: string;
}) {
	return (
		<span
			role="img"
			aria-label={`${stars} out of 5 stars`}
			className="inline-flex text-fuchsia-400"
		>
			{outOf.map((star) => (
				<svg
					key={star}
					aria-hidden="true"
					focusable="false"
					width={size}
					height={size}
					fill="currentColor"
				>
					<use href={`#${star <= stars ? starFilled : starEmpty}`} />
				</svg>
			))}
		</span>
	);
}
