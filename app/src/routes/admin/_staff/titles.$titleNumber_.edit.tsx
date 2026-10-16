import {
	createFileRoute,
	Link,
	notFound,
	useNavigate,
} from "@tanstack/react-router";
import { TitleForm } from "#/components/titleForm";
import { useStaffFn } from "#/components/useStaffFn";
import { parseTitleNumber } from "#/lib/titleNumber";
import {
	titleFormChoices,
	titlePage,
	updateTitle,
} from "#/server/staff/titles";

/** Changing a Title's details on the Title form. Its Title number never changes. */
export const Route = createFileRoute("/admin/_staff/titles/$titleNumber_/edit")(
	{
		loader: async ({ params }) => {
			const titleNumber = parseTitleNumber(params.titleNumber);
			if (titleNumber === null) {
				throw notFound();
			}
			const page = await titlePage({ data: { titleNumber } });
			if (!page) {
				throw notFound();
			}
			return { title: page, choices: await titleFormChoices() };
		},
		component: EditTitle,
		notFoundComponent: NoSuchTitle,
	},
);

function NoSuchTitle() {
	const { titleNumber } = Route.useParams();
	return <p>No Title has number {titleNumber}.</p>;
}

function EditTitle() {
	const { title, choices } = Route.useLoaderData();
	const navigate = useNavigate();
	const update = useStaffFn(updateTitle);
	const titlePageLink = {
		to: "/admin/titles/$titleNumber",
		params: { titleNumber: String(title.titleNumber) },
	} as const;

	return (
		<article className="space-y-6">
			<header>
				<h1 className="text-3xl font-bold">{title.name}</h1>
				<p className="text-muted-foreground">Title {title.titleNumber}</p>
			</header>
			<TitleForm
				title={{
					titleNumber: title.titleNumber,
					name: title.name,
					yearMade: title.yearMade,
					certificationCode: title.certification?.code ?? null,
					rating: title.rating,
					review: title.review ?? "",
					mainLanguageCode: title.mainLanguage?.code ?? null,
					categoryCodes: title.categories.map((category) => category.code),
					// One made in several shows the first, and keeps the rest unless Staff change it.
					countryCode: title.countries[0]?.code ?? null,
					tmdbMatch: title.tmdbMatch,
				}}
				posterPath={title.posterPath}
				choices={choices}
				adding={false}
				saveLabel="Save details"
				cancel={
					<Link
						{...titlePageLink}
						className="text-sm underline underline-offset-4"
					>
						Cancel
					</Link>
				}
				onSave={async (details) => {
					const outcome = await update({ data: details });
					if (outcome === undefined) {
						return;
					}
					if (!outcome.updated) {
						switch (outcome.reason) {
							case "noSuchTitle":
								return `No Title has number ${title.titleNumber}.`;
							case "needsMainLanguage":
								return "It's spoken in other Languages too, so it needs a main Language.";
							case "tmdbDidNotAnswer":
								return "TMDB didn't answer, so nothing was saved. Try again in a moment.";
						}
					}
					await navigate(titlePageLink);
				}}
			/>
		</article>
	);
}
