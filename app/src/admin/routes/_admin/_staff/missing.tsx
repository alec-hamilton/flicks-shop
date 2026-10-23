import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeading } from "#/admin/components/pageHeading";
import { Button } from "#/admin/components/ui/button";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/admin/components/ui/table";
import { choiceName } from "#/admin/lib/format";
import { missingCopies } from "#/admin/server/staff/lists";

/**
 * Every missing Copy, by Title, for Staff to look for. A Copy that turns up opens from here, to
 * put it back in stock.
 */
export const Route = createFileRoute("/_admin/_staff/missing")({
	loader: () => missingCopies(),
	component: MissingCopies,
});

function MissingCopies() {
	const copies = Route.useLoaderData();

	return (
		<div className="space-y-4">
			<PageHeading>
				{copies.length === 1
					? "1 missing Copy"
					: `${copies.length} missing Copies`}
			</PageHeading>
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
										to="/titles/$titleNumber"
										params={{ titleNumber: String(copy.titleNumber) }}
										className="underline underline-offset-4"
									>
										{copy.titleName}
									</Link>
								</TableCell>
								<TableCell>
									<Link
										to="/copies/$copyLabel"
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
											to="/copies/$copyLabel"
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
