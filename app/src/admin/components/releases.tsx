import { Link } from "@tanstack/react-router";
import { AddCopies } from "#/admin/components/addCopies";
import { AddToVisit } from "#/admin/components/addToVisit";
import { copyStateVariant } from "#/admin/components/copyStateBadge";
import { Badge } from "#/admin/components/ui/badge";
import {
	Card,
	CardAction,
	CardContent,
	CardDescription,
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
	choiceName,
	formatDay,
	formatDays,
	formatPence,
	formatShortDay,
	memberName,
} from "#/admin/lib/format";
import type { ReleaseTerms } from "#/admin/lib/releaseTerms";
import {
	copiesInListOrder,
	copyStateCodeNamed,
	termsKind,
} from "#/admin/lib/titleReleases";
import { cn } from "#/admin/lib/utils";
import type {
	NewReleaseChoices,
	ReleaseCopy,
	TitleRelease,
} from "#/admin/server/staff/releases.server";
import { AddRelease } from "./releases/addRelease";
import { EditTerms } from "./releases/editTerms";
import type { ReleasesTitle } from "./releases/releasesTitle";
import { RemoveRelease } from "./releases/removeRelease";

/**
 * A Title's Releases, each with its terms, which Staff can change, and its Copies, with who has
 * each one Out, each opening its Copy's page and each in stock with Add to visit. Staff add a
 * Release in a Format it has none in, and Copies to a Release, and remove a Release with no
 * Copies.
 */
export function TitleReleases({
	titleNumber,
	titleName,
	releases,
	newReleaseChoices,
}: {
	titleNumber: number;
	titleName: string;
	releases: TitleRelease[];
	newReleaseChoices: NewReleaseChoices;
}) {
	const title = { titleNumber, titleName };
	return (
		<section className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h2 className="text-xl font-semibold">Releases and Copies</h2>
				<AddRelease title={title} choices={newReleaseChoices} />
			</div>
			{releases.length === 0 ? (
				<p className="text-muted-foreground">
					The shop has no Release of it yet.
				</p>
			) : (
				releases.map((release) => (
					<Release key={release.format.code} title={title} release={release} />
				))
			)}
		</section>
	);
}

/** One Release: its Format, its terms and its Copies, which Staff add to, or remove it if it has none. */
function Release({
	title,
	release,
}: {
	title: ReleasesTitle;
	release: TitleRelease;
}) {
	const { titleNumber } = title;
	return (
		<Card className="gap-0 py-0">
			<CardHeader className="border-b py-4 [.border-b]:pb-4">
				<CardTitle className="text-lg">
					<h3>{choiceName(release.format)}</h3>
				</CardTitle>
				<CardDescription className="col-start-1">
					<Terms
						terms={release.terms}
						movedToBackCatalogueOn={release.movedToBackCatalogueOn}
					/>
				</CardDescription>
				{/* Under the terms on a narrow screen, so they keep the Card's width. */}
				<CardAction className="col-start-1 row-span-1 row-start-3 flex flex-wrap gap-2 justify-self-start sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:justify-end sm:justify-self-end">
					<EditTerms title={title} release={release} />
					<AddCopies
						titleNumber={titleNumber}
						titleName={title.titleName}
						release={release}
					/>
					{release.copies.length === 0 ? (
						<RemoveRelease titleNumber={titleNumber} release={release} />
					) : null}
				</CardAction>
			</CardHeader>
			{release.copies.length === 0 ? (
				<CardContent className="py-4">
					<p className="text-muted-foreground">No Copies.</p>
				</CardContent>
			) : (
				<CardContent className="pb-4">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Copy label</TableHead>
								<TableHead>State</TableHead>
								<TableHead>Out to</TableHead>
								<TableHead>Bought</TableHead>
								<TableHead className="text-right">Screen ratio</TableHead>
								<TableHead>
									<span className="sr-only">Add to visit</span>
								</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{copiesInListOrder(release.copies).map((copy) => (
								<CopyRow key={copy.copyLabel} copy={copy} />
							))}
						</TableBody>
					</Table>
				</CardContent>
			)}
		</Card>
	);
}

/**
 * A Release's terms, the amounts picked out, which of the shop's usual terms they are, if either,
 * and the day it moved to back-catalogue terms by itself, if it has.
 */
function Terms({
	terms,
	movedToBackCatalogueOn,
}: {
	terms: ReleaseTerms;
	movedToBackCatalogueOn: string | null;
}) {
	const kind = termsKind(terms);
	return (
		<p className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums [&_strong]:text-foreground">
			<span>
				<strong>{formatPence(terms.rentalPricePence)}</strong> for{" "}
				<strong>{formatDays(terms.loanPeriodDays)}</strong> ·{" "}
				<strong>{formatPence(terms.overdueRatePence)}</strong> a day Overdue
			</span>
			{kind ? (
				<Badge variant="secondary">
					{kind === "newTitle" ? "New-Title terms" : "Back-catalogue terms"}
				</Badge>
			) : null}
			{movedToBackCatalogueOn ? (
				<span>
					Moved to back-catalogue terms on{" "}
					{formatShortDay(movedToBackCatalogueOn)}
				</span>
			) : null}
		</p>
	);
}

/**
 * A Copy's row: its Copy state, and Out while it's rented, with who has it and when it's due, or
 * on the shelf while it's in stock, then when it was bought, its screen ratio and, while it's in
 * stock, Add to visit. A Retired one is muted.
 */
function CopyRow({ copy }: { copy: ReleaseCopy }) {
	const { out } = copy;
	const copyState = copyStateCodeNamed(copy.copyState);
	return (
		<TableRow className={cn(copyState === "retired" && "text-bevel-dark")}>
			<TableCell>
				<Link
					to="/copies/$copyLabel"
					params={{ copyLabel: copy.copyLabel }}
					className="underline underline-offset-4"
				>
					{copy.copyLabel}
				</Link>
			</TableCell>
			<TableCell>
				<span className="flex gap-1.5">
					<Badge variant={copyState ? copyStateVariant(copyState) : "outline"}>
						{copy.copyState}
					</Badge>
					{out ? <Badge variant="info">Out</Badge> : null}
				</span>
			</TableCell>
			<TableCell className="whitespace-normal">
				{out ? (
					<>
						<Link
							to="/members/$memberNumber"
							params={{ memberNumber: String(out.member.memberNumber) }}
							className="underline underline-offset-4"
						>
							{memberName(out.member) || "A Member"} ({out.member.memberNumber})
						</Link>
						,{" "}
						<span className="whitespace-nowrap">
							{out.dueDate ? `due ${formatDay(out.dueDate)}` : "no due date"}
						</span>
					</>
				) : copyState === "in_stock" ? (
					<span className="whitespace-nowrap text-muted-foreground">
						On the shelf
					</span>
				) : null}
			</TableCell>
			<TableCell>
				{copy.boughtDate ? formatShortDay(copy.boughtDate) : null}
			</TableCell>
			<TableCell className="text-right tabular-nums">
				{copy.screenRatio ? `${copy.screenRatio}:1` : null}
			</TableCell>
			<TableCell className="text-right">
				{copyState === "in_stock" ? (
					<AddToVisit copyLabel={copy.copyLabel} size="xs" />
				) : null}
			</TableCell>
		</TableRow>
	);
}
