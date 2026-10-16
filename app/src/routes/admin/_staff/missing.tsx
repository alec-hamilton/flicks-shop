import { createFileRoute, Link } from "@tanstack/react-router";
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
		<div className="space-y-6">
			<h1 className="text-3xl font-bold">
				Missing Copies{" "}
				<span className="text-xl font-normal text-muted-foreground">
					({copies.length})
				</span>
			</h1>
			{copies.length === 0 ? (
				<p className="text-muted-foreground">No Copies are missing.</p>
			) : (
				<table className="w-full text-left text-sm">
					<thead className="text-muted-foreground">
						<tr>
							<th className="py-1 font-medium">Title</th>
							<th className="py-1 font-medium">Format</th>
							<th className="py-1 font-medium">Copy label</th>
						</tr>
					</thead>
					<tbody>
						{copies.map((copy) => (
							<tr key={copy.copyLabel} className="border-t align-top">
								<td className="py-2 pr-4">
									<Link
										to="/admin/titles/$titleNumber"
										params={{ titleNumber: String(copy.titleNumber) }}
										className="underline underline-offset-4"
									>
										{copy.titleName}
									</Link>
								</td>
								<td className="py-2 pr-4">{choiceName(copy.format)}</td>
								<td className="py-2 font-mono">
									<Link
										to="/admin/copies/$copyLabel"
										params={{ copyLabel: copy.copyLabel }}
										className="underline underline-offset-4"
									>
										{copy.copyLabel}
									</Link>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</div>
	);
}
