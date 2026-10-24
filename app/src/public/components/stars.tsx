/** A Star rating, as stars out of 5. */
export function Stars({ stars }: { stars: number }) {
	return (
		<span role="img" aria-label={`${stars} out of 5 stars`}>
			{"★".repeat(stars)}
			{"☆".repeat(5 - stars)}
		</span>
	);
}
