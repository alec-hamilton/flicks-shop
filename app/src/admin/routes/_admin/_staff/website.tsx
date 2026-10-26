import { useForm } from "@tanstack/react-form";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { PageHeading } from "#/admin/components/pageHeading";
import { problemWith, TextField } from "#/admin/components/textField";
import { Button } from "#/admin/components/ui/button";
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "#/admin/components/ui/card";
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
	featuredItems,
	newsItems,
	postFeaturedItem,
	postNewsItem,
} from "#/admin/server/staff/website";
import type {
	ListedFeaturedItem,
	ListedNewsItem,
	PostedAt,
} from "#/admin/server/staff/website.server";

/**
 * What Staff post to the website's home page: its news and the line above its Featured Titles.
 * The home page shows the newest of each, so Staff change one by posting another, never by
 * editing or deleting one.
 */
export const Route = createFileRoute("/_admin/_staff/website")({
	loader: async () => {
		const [news, featured] = await Promise.all([newsItems(), featuredItems()]);
		return { news, featured };
	},
	component: Website,
});

/** What Staff read once something is posted: Hyperdrive caches the website's reads for a minute. */
const showsWithinAMinute = "The home page shows it within a minute.";

function Website() {
	const { news, featured } = Route.useLoaderData();

	return (
		<div className="space-y-4">
			<PageHeading aside="The home page shows the newest of each.">
				Website
			</PageHeading>
			<Tabs defaultValue="news">
				<TabsList>
					<TabsTrigger value="news">News items ({news.length})</TabsTrigger>
					<TabsTrigger value="featured">
						Featured items ({featured.length})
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
