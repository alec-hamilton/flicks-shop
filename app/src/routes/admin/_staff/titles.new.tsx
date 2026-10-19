import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { TitleForm } from "#/components/titleForm";
import { Button } from "#/components/ui/button";
import { useStaffFn } from "#/components/useStaffFn";
import { windowTitle } from "#/lib/format";
import {
	addTitle,
	suggestedTitleNumber,
	titleFormChoices,
} from "#/server/staff/titles";

/** Adding a Title, with the next Title number suggested, so a new film is in the day it arrives. */
export const Route = createFileRoute("/admin/_staff/titles/new")({
	loader: async () => ({
		suggested: await suggestedTitleNumber(),
		choices: await titleFormChoices(),
	}),
	head: () => ({ meta: [{ title: windowTitle("Add a Title") }] }),
	component: AddTitle,
});

function AddTitle() {
	const { suggested, choices } = Route.useLoaderData();
	const navigate = useNavigate();
	const add = useStaffFn(addTitle);

	return (
		<article className="space-y-6">
			<TitleForm
				title={{
					titleNumber: suggested,
					name: "",
					yearMade: null,
					certificationCode: null,
					rating: null,
					review: "",
					mainLanguageCode: null,
					categoryIds: [],
					countryCodes: [],
					tmdbMatch: null,
				}}
				posterPath={null}
				choices={choices}
				adding
				saveLabel="Add Title"
				cancel={
					<Button asChild variant="outline">
						<Link to="/admin/titles">Cancel</Link>
					</Button>
				}
				onSave={async (title) => {
					const outcome = await add({ data: title });
					if (outcome === undefined) {
						return;
					}
					if (!outcome.added) {
						switch (outcome.reason) {
							case "titleNumberInUse":
								return `Title number ${title.titleNumber} is in use. Give this Title another.`;
							case "tmdbDidNotAnswer":
								return "TMDB didn't answer, so nothing was saved. Try again in a moment.";
						}
					}
					await navigate({
						to: "/admin/titles/$titleNumber",
						params: { titleNumber: String(outcome.titleNumber) },
					});
				}}
			/>
		</article>
	);
}
