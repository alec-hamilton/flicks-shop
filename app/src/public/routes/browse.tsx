import { createFileRoute, notFound } from "@tanstack/react-router";
import { cn } from "cn";
import { startTransition, useOptimistic } from "react";
import { Dropdown } from "../components/dropdown";
import { fuchsiaButton, smallFuchsiaButton } from "../components/fuchsiaButton";
import { MultiSelect } from "../components/multiSelect";
import { PosterGrid } from "../components/posterGrid";
import { SectionPanel } from "../components/sectionPanel";
import {
	afterTitlesShown,
	type Browse,
	type BrowseSort,
	browseFrom,
	browseParams,
	browseSorts,
	changedBrowse,
	lastBatch,
	loadMore,
	maxCategories,
	parseSort,
} from "../lib/browse";
import { chosenLanguage, languageChoices } from "../lib/languageChoices";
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
 * Browse, at its old address: every publicly visible Title, filtered and sorted as the visitor
 * chooses, 48 at first and 48 more each time they press Load more, up to 480, with what they chose
 * and how many batches they see in the address. Its controls and Load more are form controls, not
 * links, so bots can't crawl every combination of them (ADR-0011). Not found past the last batch.
 * The old site numbered its Categories and Languages its own way, so an old link may filter by
 * another or by none there is, which is accepted, as ADR-0002 accepted it for Title numbers.
 */
export const Route = createFileRoute("/browse")({
	// Every address that reaches the router is canonical, as the Worker's entry moves the rest for
	// good, so this gives back what it's given, and the router moves nothing.
	validateSearch: (search: Record<string, unknown>) =>
		browseParams(browseFrom(search)),
	loaderDeps: ({ search }) => browseFrom(search),
	loader: async ({ deps }) => {
		const page = await browsePage({ data: deps });
		if (deps.batches > lastBatch(page.titleCount)) {
			throw notFound();
		}
		return page;
	},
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
	const navigate = Route.useNavigate();
	// What the visitor chose, which the controls show while its Titles load, so a change made
	// before then, such as a second Category picked or Load more pressed again, builds on it. The
	// Titles already shown stay until the new ones arrive.
	const [browse, choose] = useOptimistic(Route.useLoaderDeps());
	const filtered =
		browse.categoryIds.length > 0 || browse.languageCode !== null;

	/** Moves the address to the chosen browse: to the top for a change, or not for Load more. */
	function browseTo(chosen: Browse, { resetScroll }: { resetScroll: boolean }) {
		startTransition(async () => {
			choose(chosen);
			await navigate({ search: browseParams(chosen), resetScroll });
		});
	}

	function change(changes: Partial<Omit<Browse, "batches">>) {
		browseTo(changedBrowse(browse, changes), { resetScroll: true });
	}

	const language = languageChoices(languages, browse.languageCode);
	const after = afterTitlesShown(browse, titleCount);
	// Each control's label and box take a row of the controls' grid each, from 768px, so the boxes
	// line up under their labels, Clear filters among them, however tall picked Categories make one.
	const control = "md:row-span-2 md:grid md:grid-rows-subgrid";

	return (
		<>
			<h1>Browse</h1>
			{/*
			 * The boxes in a row from 768px, where there's room for what they show: below it, each a row of
			 * its own, as wide as the page, where a long choice's name is cut short.
			 */}
			<div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-[repeat(3,minmax(0,1fr))_auto] md:gap-x-2 md:gap-y-1">
				<MultiSelect
					label="Categories"
					noun="Category"
					picked={browse.categoryIds}
					choices={categories.map(({ id, name, titleCount }) => ({
						key: id,
						name,
						count: titleCount,
					}))}
					max={maxCategories}
					onChange={(categoryIds) => change({ categoryIds })}
					className={control}
				/>
				<Dropdown
					label="Language"
					value={language.value}
					choices={language.choices}
					onChange={(value) => change({ languageCode: chosenLanguage(value) })}
					className={control}
				/>
				<Dropdown
					label="Sort by"
					value={browse.sort}
					choices={browseSorts.map((sort) => ({
						value: sort,
						name: sortNames[sort],
					}))}
					onChange={(value) => {
						const sort = parseSort(value);
						if (sort) {
							change({ sort });
						}
					}}
					className={control}
				/>
				{/*
				 * Clear filters, as tall as the boxes beside it. Always there, so nothing moves as a filter
				 * is chosen, and disabled while nothing's filtered. Disabled, it stays focusable, so a
				 * keyboard user who presses it keeps their place.
				 */}
				<button
					type="button"
					aria-disabled={!filtered}
					className={cn(
						smallFuchsiaButton,
						"h-10 justify-self-start px-4 text-sm font-medium whitespace-nowrap md:col-start-4 md:row-start-2",
						!filtered && "cursor-default opacity-50 hover:bg-layer2",
					)}
					onClick={
						filtered
							? () => change({ categoryIds: [], languageCode: null })
							: undefined
					}
				>
					Clear filters
				</button>
			</div>
			{titleCount === 0 ? (
				<SectionPanel className="mt-4 md:mt-6">
					<p>
						No movies match all of these filters. Try removing a Category, or
						choosing Any Language.
					</p>
				</SectionPanel>
			) : (
				<>
					<p className="mt-4 md:mt-6">
						Showing {titles.length.toLocaleString("en-GB")} of{" "}
						{titleCount.toLocaleString("en-GB")}
					</p>
					{/* Each card says how long its Title runs, as the running-time sorts sort by it. */}
					<PosterGrid
						titles={titles}
						extra={({ runningTimeMinutes }) =>
							runningTimeMinutes ? `${runningTimeMinutes} minutes` : null
						}
						className="mt-4"
					/>
					{/* Until the last batch is shown, or the most browse shows at once. */}
					{after === "load more" ? (
						<div className="mt-6 flex justify-center">
							<button
								type="button"
								className={fuchsiaButton}
								onClick={() =>
									browseTo(loadMore(browse), { resetScroll: false })
								}
							>
								Load more
							</button>
						</div>
					) : null}
					{after === "narrow" ? (
						<p className="mt-6 text-center">
							That's as many as we can show at once. To see others, choose a
							Category or a Language, or sort another way.
						</p>
					) : null}
				</>
			)}
		</>
	);
}
