import { createFileRoute, Link } from "@tanstack/react-router";
import { Card, CardContent, CardHeader } from "#/components/card";
import { DownloadCatalogueSpreadsheet } from "#/components/catalogueSpreadsheet";
import { PageHeading } from "#/components/pageHeading";
import { Table } from "#/components/table";
import { Button } from "#/components/ui/button";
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
					<Table>
						<thead>
							<tr>
								<th>Title no.</th>
								<th>Title</th>
								<th>Copy label</th>
								<th>Format</th>
								<th>
									<span className="sr-only">Actions</span>
								</th>
							</tr>
						</thead>
						<tbody>
							{copies.map((copy) => (
								<tr key={copy.copyLabel}>
									<td className="font-mono">{copy.titleNumber}</td>
									<td className="min-w-32">
										<Link
											to="/admin/titles/$titleNumber"
											params={{ titleNumber: String(copy.titleNumber) }}
											className="underline underline-offset-4"
										>
											{copy.titleName}
										</Link>
									</td>
									<td className="font-mono whitespace-nowrap">
										<Link
											to="/admin/copies/$copyLabel"
											params={{ copyLabel: copy.copyLabel }}
											className="underline underline-offset-4"
										>
											{copy.copyLabel}
										</Link>
									</td>
									<td>{choiceName(copy.format)}</td>
									<td className="text-right">
										<Button asChild variant="outline" size="sm">
											<Link
												to="/admin/copies/$copyLabel"
												params={{ copyLabel: copy.copyLabel }}
											>
												Open Copy
											</Link>
										</Button>
									</td>
								</tr>
							))}
						</tbody>
					</Table>
				)}
			</div>
			<aside aria-labelledby="catalogue-spreadsheet">
				<Card>
					<CardHeader
						heading={
							<h2 id="catalogue-spreadsheet" className="text-xl font-semibold">
								Catalogue spreadsheet
							</h2>
						}
					/>
					<CardContent>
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
