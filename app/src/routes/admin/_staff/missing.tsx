import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeading } from "#/components/pageHeading";
import { Button } from "#/components/ui/button";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { choiceName } from "#/lib/format";
import { missingCopies } from "#/server/staff/lists";

/**
 * Every missing Copy, by Title, for Staff to look for. A Copy that turns up opens from here, to
 * put it back in stock.
 */
export const Route = createFileRoute("/admin/_staff/missing")({
	loader: () => missingCopies(),
	component: MissingCopies,
});

function MissingCopies() {
	const copies = Route.useLoaderData();

	return (
		<div className="space-y-4">
			<PageHeading
				aside={
					copies.length === 0
						? undefined
						: "By Title. Found one? Open it and set it in stock."
				}
			>
				{copies.length === 1
					? "1 missing Copy"
					: `${copies.length} missing Copies`}
			</PageHeading>
			{copies.length === 0 ? (
				<p className="text-muted-foreground">No Copies are missing.</p>
			) : (
				<div className="rounded-md border bg-card">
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
				</div>
			)}
		</div>
	);
}
