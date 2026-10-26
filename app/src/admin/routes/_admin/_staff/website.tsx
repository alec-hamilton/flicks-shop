import { useForm } from "@tanstack/react-form";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeading } from "#/admin/components/pageHeading";
import { problemWith, TextField } from "#/admin/components/textField";
import { Badge } from "#/admin/components/ui/badge";
import { Button } from "#/admin/components/ui/button";
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "#/admin/components/ui/card";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "#/admin/components/ui/dialog";
import { ArrowDownGlyph, ArrowUpGlyph } from "#/admin/components/ui/glyphs";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/admin/components/ui/table";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "#/admin/components/ui/tabs";
import { useStaffFn } from "#/admin/components/useStaffFn";
import { formatShortDay } from "#/admin/lib/format";
import {
	buttonLink,
	missingButtonHalf,
	needsButtonLink,
	needsButtonTitle,
	newsContent,
	newsTitle,
} from "#/admin/lib/websiteDetails";
import {
	clearFeaturedTitles,
	featuredItems,
	featuredTitles,
	moveFeaturedTitle,
	newsItems,
	postFeaturedItem,
	postNewsItem,
} from "#/admin/server/staff/website";
import type {
	ListedFeaturedItem,
	ListedFeaturedTitle,
	ListedNewsItem,
	PostedAt,
} from "#/admin/server/staff/website.server";

/**
 * What Staff post to the website's home page: its news and the line above its Featured Titles,
 * and the order of the Featured Titles. The home page shows the newest News item and Featured
 * item, so Staff change one by posting another, never by editing or deleting one. Staff feature a
 * Title from its page, and reorder or clear the Featured Titles here.
 */
export const Route = createFileRoute("/_admin/_staff/website")({
	loader: async () => {
		const [news, featured, titles] = await Promise.all([
			newsItems(),
			featuredItems(),
			featuredTitles(),
		]);
		return { news, featured, titles };
	},
	component: Website,
});

/** What Staff read once something is posted: Hyperdrive caches the website's reads for a minute. */
const showsWithinAMinute = "The home page shows it within a minute.";

function Website() {
	const { news, featured, titles } = Route.useLoaderData();

	return (
		<div className="space-y-4">
			<PageHeading aside="What the home page shows.">Website</PageHeading>
			<Tabs defaultValue="news">
				<TabsList>
					<TabsTrigger value="news">News items ({news.length})</TabsTrigger>
					<TabsTrigger value="featured">
						Featured items ({featured.length})
					</TabsTrigger>
					<TabsTrigger value="titles">
						Featured Titles ({titles.length})
					</TabsTrigger>
				</TabsList>
				<TabsContent value="news" className="space-y-4">
					{/* Keyed by the newest, so once one is posted the form starts again as a copy of it. */}
					<PostNewsItem key={news[0]?.id ?? "none"} newest={news[0]} />
					<NewsItems items={news} />
				</TabsContent>
				<TabsContent value="featured" className="space-y-4">
					<PostFeaturedItem
						key={featured[0]?.id ?? "none"}
						newest={featured[0]}
					/>
					<FeaturedItems items={featured} />
				</TabsContent>
				<TabsContent value="titles" className="space-y-4">
					<FeaturedTitles titles={titles} />
				</TabsContent>
			</Tabs>
		</div>
	);
}

/** When something was posted, as the list shows it: 19 Mar 2025, 21:27. */
function formatPosted(posted: PostedAt | null): string {
	return posted === null
		? "Not known"
		: `${formatShortDay(posted.date)}, ${posted.time}`;
}

/** A blank News item, for Staff to start one from scratch. */
const blankNewsItem = {
	title: "",
	content: "",
	buttonTitle: "",
	buttonLink: "",
};

/**
 * Posting a News item. The form starts as a copy of the newest, so a typo is fixed by posting a
 * corrected copy.
 */
function PostNewsItem({ newest }: { newest: ListedNewsItem | undefined }) {
	const router = useRouter();
	const post = useStaffFn(postNewsItem, "Couldn't post the News item");
	const form = useForm({
		defaultValues: newest
			? {
					title: newest.title,
					content: newest.content,
					buttonTitle: newest.buttonTitle ?? "",
					buttonLink: newest.buttonLink ?? "",
				}
			: blankNewsItem,
		onSubmit: async ({ value }) => {
			const outcome = await post({ data: value });
			if (outcome) {
				toast.success("News item posted", { description: showsWithinAMinute });
				await router.invalidate();
			}
		},
	});

	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-lg">
					<h2 id="post-news-item">Post a News item</h2>
				</CardTitle>
			</CardHeader>
			<CardContent>
				<form
					aria-labelledby="post-news-item"
					onSubmit={(event) => {
						event.preventDefault();
						void form.handleSubmit();
					}}
					className="max-w-[680px] space-y-5"
				>
					<p className="text-sm text-muted-foreground">
						Starts as a copy of the newest, so fix a typo by posting a corrected
						copy. Once posted, a News item never changes.
					</p>
					<form.Field
						name="title"
						validators={{
							onSubmit: ({ value }) => problemWith(newsTitle, value),
						}}
					>
						{(field) => <TextField field={field} label="Title" required />}
					</form.Field>
					<form.Field
						name="content"
						validators={{
							onSubmit: ({ value }) => problemWith(newsContent, value),
						}}
					>
						{(field) => (
							<TextField
								field={field}
								label="What it says"
								lines={5}
								required
							/>
						)}
					</form.Field>
					<div className="grid grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))] gap-4">
						<form.Field
							name="buttonTitle"
							validators={{
								onSubmit: ({ value, fieldApi }) =>
									missingButtonHalf({
										buttonTitle: value,
										buttonLink: fieldApi.form.getFieldValue("buttonLink"),
									}) === "buttonTitle"
										? needsButtonTitle
										: undefined,
							}}
						>
							{(field) => (
								<TextField
									field={field}
									label="What its button says (optional)"
									hint="Such as Buy tickets."
								/>
							)}
						</form.Field>
						<form.Field
							name="buttonLink"
							validators={{
								// Once typed, so a slip shows before Staff move on.
								onBlur: ({ value }) => problemWith(buttonLink, value),
								onSubmit: ({ value, fieldApi }) =>
									problemWith(buttonLink, value) ??
									(missingButtonHalf({
										buttonTitle: fieldApi.form.getFieldValue("buttonTitle"),
										buttonLink: value,
									}) === "buttonLink"
										? needsButtonLink
										: undefined),
							}}
						>
							{(field) => (
								<TextField
									field={field}
									label="Where it goes (optional)"
									hint="A web address, such as https://20thcenturyflicks.as.me."
									inputMode="url"
								/>
							)}
						</form.Field>
					</div>
					<form.Subscribe selector={(state) => state.isSubmitting}>
						{(submitting) => (
							<div className="flex flex-wrap gap-2">
								<Button type="submit" disabled={submitting}>
									Post
								</Button>
								<Button
									type="button"
									variant="outline"
									onClick={() => form.reset(blankNewsItem)}
								>
									Start blank
								</Button>
							</div>
						)}
					</form.Subscribe>
				</form>
			</CardContent>
		</Card>
	);
}

/** Every News item, newest first. */
function NewsItems({ items }: { items: ListedNewsItem[] }) {
	if (items.length === 0) {
		return (
			<p className="text-muted-foreground">
				No News item has been posted, so the home page shows no news.
			</p>
		);
	}
	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead>Posted</TableHead>
					<TableHead>News item</TableHead>
					<TableHead>Button</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{items.map((item) => (
					<TableRow key={item.id} className="align-top">
						<TableCell>{formatPosted(item.posted)}</TableCell>
						<TableCell className="space-y-1 whitespace-normal">
							<p className="font-bold">{item.title}</p>
							<p className="whitespace-pre-line">{item.content}</p>
						</TableCell>
						<TableCell className="space-y-1 whitespace-normal">
							{item.buttonTitle || item.buttonLink ? (
								<>
									<p>{item.buttonTitle}</p>
									<p className="break-all text-muted-foreground">
										{item.buttonLink}
									</p>
								</>
							) : (
								<p className="text-muted-foreground">None</p>
							)}
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}

/** Posting a Featured item, the form starting as a copy of the newest, as News items' does. */
function PostFeaturedItem({
	newest,
}: {
	newest: ListedFeaturedItem | undefined;
}) {
	const router = useRouter();
	const post = useStaffFn(postFeaturedItem, "Couldn't post the Featured item");
	const form = useForm({
		defaultValues: { text: newest?.text ?? "" },
		onSubmit: async ({ value }) => {
			const outcome = await post({ data: value });
			if (outcome) {
				toast.success("Featured item posted", {
					description: showsWithinAMinute,
				});
				await router.invalidate();
			}
		},
	});

	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-lg">
					<h2 id="post-featured-item">Post a Featured item</h2>
				</CardTitle>
			</CardHeader>
			<CardContent>
				<form
					aria-labelledby="post-featured-item"
					onSubmit={(event) => {
						event.preventDefault();
						void form.handleSubmit();
					}}
					className="max-w-[680px] space-y-5"
				>
					<p className="text-sm text-muted-foreground">
						The line the home page shows above its Featured Titles. Starts as a
						copy of the newest, so fix a typo by posting a corrected copy. Once
						posted, a Featured item never changes.
					</p>
					<form.Field name="text">
						{(field) => (
							<TextField
								field={field}
								label="Text"
								hint="Leave it blank for no line above the Featured Titles."
							/>
						)}
					</form.Field>
					<form.Subscribe selector={(state) => state.isSubmitting}>
						{(submitting) => (
							<div className="flex flex-wrap gap-2">
								<Button type="submit" disabled={submitting}>
									Post
								</Button>
								<Button
									type="button"
									variant="outline"
									onClick={() => form.reset({ text: "" })}
								>
									Start blank
								</Button>
							</div>
						)}
					</form.Subscribe>
				</form>
			</CardContent>
		</Card>
	);
}

/** Every Featured item, newest first. */
function FeaturedItems({ items }: { items: ListedFeaturedItem[] }) {
	if (items.length === 0) {
		return (
			<p className="text-muted-foreground">
				No Featured item has been posted, so the home page shows no line above
				its Featured Titles.
			</p>
		);
	}
	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead>Posted</TableHead>
					<TableHead>Text</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{items.map((item) => (
					<TableRow key={item.id} className="align-top">
						<TableCell>{formatPosted(item.posted)}</TableCell>
						<TableCell className="whitespace-normal">
							{item.text ?? (
								<span className="text-muted-foreground">
									No line: the home page shows none
								</span>
							)}
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}

/**
 * The Featured Titles, in Staff's order, the home page's first, those it leaves out marked. Each
 * moves up or down a place, and the list clears.
 */
function FeaturedTitles({ titles }: { titles: ListedFeaturedTitle[] }) {
	if (titles.length === 0) {
		return (
			<p className="text-muted-foreground">
				No Title is featured, so the home page shows no Featured Titles. Press
				Featured on a Title's page to feature it.
			</p>
		);
	}
	return (
		<>
			<div className="flex flex-wrap items-start justify-between gap-4">
				<p className="max-w-[680px] text-sm text-muted-foreground">
					The home page shows them in this order, under the newest Featured
					item. Press Featured on a Title's page to add it to the end, or to
					take it off. A Title with no Copy the public can rent stays on this
					list, but the home page leaves it out until it has one again.
				</p>
				<ClearFeaturedTitles count={titles.length} />
			</div>
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead className="text-right">Place</TableHead>
						<TableHead>Title</TableHead>
						<TableHead>Name</TableHead>
						<TableHead>On the website</TableHead>
						<TableHead>
							<span className="sr-only">Move</span>
						</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{titles.map((title, index) => (
						<TableRow key={title.titleNumber}>
							<TableCell className="text-right tabular-nums">
								{index + 1}
							</TableCell>
							<TableCell className="tabular-nums">
								<Link
									to="/titles/$titleNumber"
									params={{ titleNumber: String(title.titleNumber) }}
									className="font-medium underline underline-offset-4"
								>
									{title.titleNumber}
								</Link>
							</TableCell>
							<TableCell className="whitespace-normal">
								{title.name}
								{title.yearMade === null ? null : (
									<span className="text-muted-foreground">
										{" "}
										({title.yearMade})
									</span>
								)}
							</TableCell>
							<TableCell>
								{title.publiclyVisible ? (
									"Shown"
								) : (
									<Badge variant="muted">Hidden from the website</Badge>
								)}
							</TableCell>
							<TableCell>
								<MoveFeaturedTitle
									title={title}
									first={index === 0}
									last={index === titles.length - 1}
								/>
							</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
		</>
	);
}

/** Moving a Featured Title a place up or down the list, as far as its ends. */
function MoveFeaturedTitle({
	title,
	first,
	last,
}: {
	title: ListedFeaturedTitle;
	first: boolean;
	last: boolean;
}) {
	const router = useRouter();
	const move = useStaffFn(moveFeaturedTitle, "Couldn't move the Title");
	const [moving, setMoving] = useState(false);
	const moveTo = async (direction: "up" | "down") => {
		setMoving(true);
		try {
			if (await move({ data: { titleNumber: title.titleNumber, direction } })) {
				await router.invalidate();
			}
		} finally {
			setMoving(false);
		}
	};
	return (
		<div className="flex gap-1">
			<Button
				type="button"
				variant="outline"
				size="icon-sm"
				aria-label={`Move ${title.name} up`}
				disabled={first || moving}
				onClick={() => moveTo("up")}
			>
				<ArrowUpGlyph />
			</Button>
			<Button
				type="button"
				variant="outline"
				size="icon-sm"
				aria-label={`Move ${title.name} down`}
				disabled={last || moving}
				onClick={() => moveTo("down")}
			>
				<ArrowDownGlyph />
			</Button>
		</div>
	);
}

/** Clearing the Featured Titles, after Staff confirm in a dialog. */
function ClearFeaturedTitles({ count }: { count: number }) {
	const router = useRouter();
	const clear = useStaffFn(
		clearFeaturedTitles,
		"Couldn't clear the Featured Titles",
	);
	const [open, setOpen] = useState(false);
	const [clearing, setClearing] = useState(false);
	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<Button type="button" variant="outline">
					Clear the list…
				</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader destructive>
					<DialogTitle>Clear the Featured Titles?</DialogTitle>
					<DialogDescription>
						{count === 1
							? "Its one Title comes off the list"
							: `All ${count} Titles come off the list`}
						, and the home page shows no Featured Titles until one is featured
						again. This can't be undone.
					</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<DialogClose asChild>
						<Button type="button" variant="outline">
							Cancel
						</Button>
					</DialogClose>
					<Button
						type="button"
						variant="destructive"
						disabled={clearing}
						onClick={async () => {
							setClearing(true);
							try {
								if (await clear()) {
									setOpen(false);
									toast.success("Featured Titles cleared", {
										description: "The home page drops them within a minute.",
									});
									await router.invalidate();
								}
							} finally {
								setClearing(false);
							}
						}}
					>
						Clear the list
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
