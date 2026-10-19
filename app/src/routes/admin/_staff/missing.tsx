import { createFileRoute, Link } from "@tanstack/react-router";
import { PageNote } from "#/components/pageNote";
import { Button } from "#/components/ui/button";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { choiceName, windowTitle } from "#/lib/format";
import { missingCopies } from "#/server/staff/lists";

/**
 * Every missing Copy, by Title, for Staff to look for. A Copy that turns up opens from here, to
 * put it back in stock.
 */
export const Route = createFileRoute("/admin/_staff/missing")({
	loader: () => missingCopies(),
	head: ({ loaderData }) => ({
		meta: [
			{
				title: windowTitle(
					loaderData?.length === 1
						? "1 missing Copy"
						: `${loaderData?.length ?? 0} missing Copies`,
				),
			},
		],
	}),
	component: MissingCopies,
});

function MissingCopies() {
	const copies = Route.useLoaderData();

	return (
		<div className="space-y-4">
			{copies.length === 0 ? null : (
				<PageNote>By Title. Found one? Open it and set it in stock.</PageNote>
			)}
			{copies.length === 0 ? (
				<p className="text-muted-foreground">No Copies are missing.</p>
			) : (
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Title no.</TableHead>
							<TableHead>Title</TableHead>
							<TableHead>Copy label</TableHead>
							<TableHead>Format</TableHead>
							<TableHead>
								<span className="sr-only">Actions</span>
							</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{copies.map((copy) => (
							<TableRow key={copy.copyLabel}>
								<TableCell>{copy.titleNumber}</TableCell>
								<TableCell className="min-w-32 whitespace-normal">
									<Link
										to="/admin/titles/$titleNumber"
										params={{ titleNumber: String(copy.titleNumber) }}
										className="underline underline-offset-4"
									>
										{copy.titleName}
									</Link>
								</TableCell>
								<TableCell>
									<Link
										to="/admin/copies/$copyLabel"
										params={{ copyLabel: copy.copyLabel }}
										className="underline underline-offset-4"
									>
										{copy.copyLabel}
									</Link>
								</TableCell>
								<TableCell>{choiceName(copy.format)}</TableCell>
								<TableCell className="text-right">
									<Button asChild variant="outline" size="sm">
										<Link
											to="/admin/copies/$copyLabel"
											params={{ copyLabel: copy.copyLabel }}
										>
											Open Copy
										</Link>
									</Button>
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			)}
		</div>
	);
}
