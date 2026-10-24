import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Poster } from "../components/poster";
import { Stars } from "../components/stars";
import {
	type Browse,
	type BrowseSort,
	browseFrom,
	browseParams,
	browseSorts,
	changedBrowse,
	lastPage,
	maxCategories,
	pageSizes,
	parsePageSize,
	parseSort,
} from "../lib/browse";
import { browsePage } from "../server/browse";

/** What each sort is called. */
const sortNames: Record<BrowseSort, string> = {
	newest: "Newest to rent",
	year_desc: "Year (new to old)",
	year_asc: "Year (old to new)",
	rating_desc: "Star rating (high to low)",
	rating_asc: "Star rating (low to high)",
	most_rented: "Most rented",
	runtime_asc: "Running time (shortest first)",
	runtime_desc: "Running time (longest first)",
};

/**
 * Browse, at its old address: every publicly visible Title, filtered, sorted and paged as the
 * visitor chooses, with what they chose in the address. Its controls are form controls, not links,
 * so bots can't crawl every combination of them (ADR-0011). Not found past the last page. The old
 * site numbered its Categories and Languages its own way, so an old link may filter by another or
 * by none there is, which is accepted, as ADR-0002 accepted it for Title numbers.
 */
export const Route = createFileRoute("/browse")({
	// Every address that reaches the router is canonical, as the Worker's entry moves the rest for
	// good, so this gives back what it's given, and the router moves nothing.
	validateSearch: (search: Record<string, unknown>) =>
		browseParams(browseFrom(search)),
	loaderDeps: ({ search }) => browseFrom(search),
	loader: async ({ deps }) => {
		const page = await browsePage({ data: deps });
		if (deps.page > lastPage(deps, page.titleCount)) {
			throw notFound();
		}
		return page;
	},
	// The old site's title and description.
	head: () => ({
		meta: [
			{ title: "Browse our Movie Collection - 20th Century Flicks" },
			{
				name: "description",
				content:
					"Explore our extensive movie collection at 20th Century Flicks. Discover new releases, classics, and hidden gems. Rent movies locally or by post.",
			},
		],
	}),
	component: BrowsePage,
});

function BrowsePage() {
	const { categories, languages, titleCount, titles } = Route.useLoaderData();
	const browse = Route.useLoaderDeps();
	const navigate = Route.useNavigate();
	const last = lastPage(browse, titleCount);
	const filtered =
		browse.categoryIds.length > 0 || browse.languageCode !== null;

	function browseTo(changes: Partial<Browse>) {
		void navigate({ search: browseParams(changedBrowse(browse, changes)) });
	}

	return (
		<>
			<h1 className="text-3xl font-bold">Browse</h1>
			<div className="mt-4 flex flex-wrap items-end gap-4">
				<label className="flex flex-col">
					Category
					<select
						className="border p-1"
						value=""
						disabled={browse.categoryIds.length >= maxCategories}
						onChange={(event) =>
							browseTo({
								categoryIds: [
									...browse.categoryIds,
									Number(event.target.value),
								],
							})
						}
					>
						<option value="">
							{browse.categoryIds.length >= maxCategories
								? `Up to ${maxCategories} at once`
								: "Add a Category"}
						</option>
						{categories
							.filter(({ id }) => !browse.categoryIds.includes(id))
							.map(({ id, name }) => (
								<option key={id} value={id}>
									{name}
								</option>
							))}
					</select>
				</label>
				<label className="flex flex-col">
					Language
					<select
						className="border p-1"
						value={browse.languageCode ?? ""}
						onChange={(event) =>
							browseTo({ languageCode: event.target.value || null })
						}
					>
						<option value="">Any Language</option>
						{/* One with no publicly visible Title isn't offered, so has no name here. */}
						{browse.languageCode !== null &&
						!languages.some(({ code }) => code === browse.languageCode) ? (
							<option value={browse.languageCode}>Unknown Language</option>
						) : null}
						{languages.map(({ code, name }) => (
							<option key={code} value={code}>
								{name}
							</option>
						))}
					</select>
				</label>
				<label className="flex flex-col">
					Sort by
					<select
						className="border p-1"
						value={browse.sort}
						onChange={(event) => {
							const sort = parseSort(event.target.value);
							if (sort) {
								browseTo({ sort });
							}
						}}
					>
						{browseSorts.map((sort) => (
							<option key={sort} value={sort}>
								{sortNames[sort]}
							</option>
						))}
					</select>
				</label>
				<label className="flex flex-col">
					Per page
					<select
						className="border p-1"
						value={browse.pageSize}
						onChange={(event) => {
							const pageSize = parsePageSize(event.target.value);
							if (pageSize) {
								browseTo({ pageSize });
							}
						}}
					>
						{pageSizes.map((size) => (
							<option key={size} value={size}>
								{size}
							</option>
						))}
					</select>
				</label>
			</div>
			{filtered ? (
				<ul className="mt-2 flex flex-wrap items-center gap-2">
					{browse.categoryIds.map((categoryId) => {
						// A Category with no publicly visible Title isn't offered, so has no name here.
						const name =
							categories.find(({ id }) => id === categoryId)?.name ??
							"Unknown Category";
						return (
							<li key={categoryId}>
								<button
									type="button"
									className="border px-2"
									aria-label={`Remove ${name}`}
									onClick={() =>
										browseTo({
											categoryIds: browse.categoryIds.filter(
												(id) => id !== categoryId,
											),
										})
									}
								>
									{name} <span aria-hidden="true">×</span>
								</button>
							</li>
						);
					})}
					<li>
						<button
							type="button"
							className="underline"
							onClick={() => browseTo({ categoryIds: [], languageCode: null })}
						>
							Clear filters
						</button>
					</li>
				</ul>
			) : null}
			<p className="mt-4">
				{titleCount.toLocaleString("en-GB")}{" "}
				{titleCount === 1 ? "movie" : "movies"} found
			</p>
			{titleCount === 0 ? (
				<p>
					No movies match all of these filters. Try removing a Category, or
					choosing Any Language.
				</p>
			) : (
				<>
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
										{title.starRating ? (
											<Stars stars={title.starRating} />
										) : null}
										{title.runningTimeMinutes ? (
											<p>{title.runningTimeMinutes} minutes</p>
										) : null}
									</div>
								</Link>
							</li>
						))}
					</ul>
					<nav
						aria-label="Pages"
						className="mt-4 flex items-center justify-center gap-4"
					>
						<button
							type="button"
							className="border px-2 disabled:opacity-50"
							disabled={browse.page <= 1}
							onClick={() => browseTo({ page: browse.page - 1 })}
						>
							Previous
						</button>
						<span>
							Page {browse.page.toLocaleString("en-GB")} of{" "}
							{last.toLocaleString("en-GB")}
						</span>
						<button
							type="button"
							className="border px-2 disabled:opacity-50"
							disabled={browse.page >= last}
							onClick={() => browseTo({ page: browse.page + 1 })}
						>
							Next
						</button>
					</nav>
				</>
			)}
		</>
	);
}
