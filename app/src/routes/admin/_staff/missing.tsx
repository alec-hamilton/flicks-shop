import { createFileRoute, Link } from "@tanstack/react-router";
import { DownloadCatalogueSpreadsheet } from "#/components/catalogueSpreadsheet";
import { PageHeading } from "#/components/pageHeading";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card";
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
 * put it back in stock. Beside them, the catalogue spreadsheet's download.
 */
export const Route = createFileRoute("/admin/_staff/missing")({
	loader: () => missingCopies(),
	component: MissingCopies,
});

function MissingCopies() {
	const copies = Route.useLoaderData();

	return (
		<div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
			<div className="min-w-0 space-y-4">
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
										<TableCell className="font-mono">
											{copy.titleNumber}
										</TableCell>
										<TableCell className="min-w-32 whitespace-normal">
											<Link
												to="/admin/titles/$titleNumber"
												params={{ titleNumber: String(copy.titleNumber) }}
												className="underline underline-offset-4"
											>
												{copy.titleName}
											</Link>
										</TableCell>
										<TableCell className="font-mono">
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
			<aside aria-labelledby="catalogue-spreadsheet">
				<Card>
					<CardHeader className="border-b">
						<CardTitle className="text-lg">
							<h2 id="catalogue-spreadsheet">Catalogue spreadsheet</h2>
						</CardTitle>
					</CardHeader>
					<CardContent className="space-y-4">
						<p className="text-sm">
							A CSV with a row for each Release that has a Copy in stock, for
							rent and not Hidden, by Title: the Title number, name and year
							made, the Format, the certificate and the main Language.
						</p>
						<DownloadCatalogueSpreadsheet
							label="Download CSV"
							variant="default"
						/>
						<p className="text-sm text-muted-foreground">
							Built fresh each time you download it.
						</p>
					</CardContent>
				</Card>
			</aside>
		</div>
	);
}
