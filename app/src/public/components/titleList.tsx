import { Link } from "@tanstack/react-router";
import type { BrowsedTitle } from "../server/catalogue";
import { Poster } from "./poster";
import { Stars } from "./stars";

/** Titles as browse lists them, each with its poster, name, year, Star rating and running time, linking to its page. */
export function TitleList({ titles }: { titles: BrowsedTitle[] }) {
	return (
		<ul className="mt-4 divide-y">
			{titles.map((title) => (
				<li key={title.titleNumber}>
					<Link
						to="/movie/$titleNumber"
						params={{ titleNumber: String(title.titleNumber) }}
						className="flex items-center gap-4 py-2"
					>
						<Poster
							name={title.name}
							posterPath={title.posterPath}
							width={92}
						/>
						<div>
							<p className="underline">{title.name}</p>
							{title.yearMade ? <p>{title.yearMade}</p> : null}
							{title.starRating ? <Stars stars={title.starRating} /> : null}
							{title.runningTimeMinutes ? (
								<p>{title.runningTimeMinutes} minutes</p>
							) : null}
						</div>
					</Link>
				</li>
			))}
		</ul>
	);
}
