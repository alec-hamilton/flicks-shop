import {
	createFileRoute,
	Link,
	notFound,
	useNavigate,
} from "@tanstack/react-router";
import { TitleForm } from "#/admin/components/titleForm";
import { Button } from "#/admin/components/ui/button";
import { useStaffFn } from "#/admin/components/useStaffFn";
import {
	titleFormChoices,
	titlePage,
	updateTitle,
} from "#/admin/server/staff/titles";
import { parseTitleNumber } from "#/shared/titleNumber";

/** Changing a Title's details on the Title form. Its Title number never changes. */
export const Route = createFileRoute(
	"/_admin/_staff/titles/$titleNumber_/edit",
)({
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
});

function NoSuchTitle() {
	const { titleNumber } = Route.useParams();
	return <p>No Title has number {titleNumber}.</p>;
}

function EditTitle() {
	const { title, choices } = Route.useLoaderData();
	const navigate = useNavigate();
	const update = useStaffFn(updateTitle, "Couldn't save the Title");
	const titlePageLink = {
		to: "/titles/$titleNumber",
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
					alternativeTitle: title.alternativeTitle,
					alternativeSpellings: title.alternativeSpellings,
					yearMade: title.yearMade,
					certificationCode: title.certification?.code ?? null,
					rating: title.rating,
					review: title.review ?? "",
					runningTimeMinutes: title.runningTimeMinutes,
					mainLanguageCode: title.mainLanguage?.code ?? null,
					categoryIds: title.categories.map((category) => category.id),
					countryCodes: title.countries.map((country) => country.code),
					tmdbMatch: title.tmdbMatch,
				}}
				posterPath={title.posterPath}
				choices={choices}
				suggestedTitleNumbers={null}
				saveLabel="Save Title"
				cancel={
					<Button asChild variant="outline">
						<Link {...titlePageLink}>Cancel</Link>
					</Button>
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
