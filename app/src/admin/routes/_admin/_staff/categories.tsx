import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { FilteredLink } from "#/admin/components/filteredLink";
import { PageHeading } from "#/admin/components/pageHeading";
import { problemWith } from "#/admin/components/textField";
import { Button } from "#/admin/components/ui/button";
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "#/admin/components/ui/card";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "#/admin/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "#/admin/components/ui/field";
import { Input } from "#/admin/components/ui/input";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/admin/components/ui/table";
import { useStaffFn } from "#/admin/components/useStaffFn";
import { categoryName } from "#/admin/lib/categoryDetails";
import { formatTitleCount } from "#/admin/lib/format";
import {
	addCategory,
	categories,
	deleteCategory,
	renameCategory,
} from "#/admin/server/staff/categories";
import type {
	CategoryRenamed,
	ListedCategory,
} from "#/admin/server/staff/categories.server";

/**
 * Every Category, by name, with how many Titles are in it, for Staff to add, rename and delete,
 * each linking to the catalogue search filtered by it. Titles are put in Categories on the Title
 * form.
 */
export const Route = createFileRoute("/_admin/_staff/categories")({
	loader: () => categories(),
	component: Categories,
});

function Categories() {
	const listed = Route.useLoaderData();

	return (
		<div className="space-y-4">
			<PageHeading>
				{listed.length === 1 ? "1 Category" : `${listed.length} Categories`}
			</PageHeading>
			<AddCategory />
			{listed.length === 0 ? (
				<p className="text-muted-foreground">
					The catalogue has no Categories.
				</p>
			) : (
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Category</TableHead>
							<TableHead className="text-right">Titles in it</TableHead>
							<TableHead>
								<span className="sr-only">Actions</span>
							</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{listed.map((category) => (
							<TableRow key={category.id}>
								<TableCell className="whitespace-normal">
									<FilteredLink filters={{ categoryIds: [category.id] }}>
										{category.name}
									</FilteredLink>
								</TableCell>
								<TableCell className="text-right tabular-nums">
									{category.titleCount.toLocaleString("en-GB")}
								</TableCell>
								<TableCell>
									<div className="flex justify-end gap-2">
										<RenameCategory category={category} />
										<DeleteCategory category={category} />
									</div>
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			)}
		</div>
	);
}

/** Why adding, renaming or deleting a Category was refused, as Staff read it. */
const categoryRefused: Record<
	Exclude<CategoryRenamed, { renamed: true }>["reason"],
	string
> = {
	nameTaken:
		"Another Category has that name, or one that differs from it only in case or spacing.",
	noSuchCategory: "That Category is no longer in the catalogue.",
};

/** Adding a Category by its name, in no Titles. */
function AddCategory() {
	const router = useRouter();
	const add = useStaffFn(addCategory, "Couldn't add the Category");
	const [name, setName] = useState("");
	const [refusal, setRefusal] = useState<string | null>(null);
	const [adding, setAdding] = useState(false);
	return (
		<Card>
			<CardHeader className="border-b">
				<CardTitle className="text-lg">
					<h2 id="add-category">Add a Category</h2>
				</CardTitle>
			</CardHeader>
			<CardContent>
				<form
					aria-labelledby="add-category"
					onSubmit={async (event) => {
						event.preventDefault();
						const problem = problemWith(categoryName, name);
						if (problem) {
							setRefusal(problem);
							return;
						}
						setAdding(true);
						try {
							const outcome = await add({ data: { name } });
							if (outcome?.added === false) {
								setRefusal(categoryRefused[outcome.reason]);
							} else if (outcome) {
								setName("");
								toast.success("Category added");
								await router.invalidate();
							}
						} finally {
							setAdding(false);
						}
					}}
					className="max-w-md"
				>
					<Field className="gap-2">
						<FieldLabel htmlFor="new-category">Name</FieldLabel>
						<div className="flex items-start gap-2">
							<div className="min-w-0 flex-1 space-y-2">
								<Input
									id="new-category"
									autoComplete="off"
									value={name}
									aria-invalid={refusal !== null}
									aria-describedby={
										refusal ? "new-category-refusal" : undefined
									}
									onChange={(event) => {
										setName(event.target.value);
										setRefusal(null);
									}}
								/>
								<FieldError id="new-category-refusal">{refusal}</FieldError>
							</div>
							<Button type="submit" disabled={adding}>
								Add
							</Button>
						</div>
					</Field>
				</form>
			</CardContent>
		</Card>
	);
}

/** Renaming a Category, in a dialog, on every Title in it. */
function RenameCategory({ category }: { category: ListedCategory }) {
	const router = useRouter();
	const rename = useStaffFn(renameCategory, "Couldn't rename the Category");
	const [open, setOpen] = useState(false);
	const [name, setName] = useState(category.name);
	const [refusal, setRefusal] = useState<string | null>(null);
	const [renaming, setRenaming] = useState(false);
	const field = `category-${category.id}-name`;
	return (
		<Dialog
			open={open}
			onOpenChange={(opening) => {
				setOpen(opening);
				setName(category.name);
				setRefusal(null);
			}}
		>
			<DialogTrigger asChild>
				<Button type="button" variant="outline" size="sm">
					Rename…
				</Button>
			</DialogTrigger>
			<DialogContent>
				<form
					onSubmit={async (event) => {
						event.preventDefault();
						const problem = problemWith(categoryName, name);
						if (problem) {
							setRefusal(problem);
							return;
						}
						setRenaming(true);
						try {
							const outcome = await rename({
								data: { id: category.id, name },
							});
							if (outcome?.renamed === false) {
								setRefusal(categoryRefused[outcome.reason]);
							} else if (outcome) {
								setOpen(false);
								toast.success("Category renamed");
								await router.invalidate();
							}
						} finally {
							setRenaming(false);
						}
					}}
					className="space-y-4"
				>
					<DialogHeader>
						<DialogTitle>Rename {category.name}</DialogTitle>
						<DialogDescription>
							Every Title in it shows the new name.
						</DialogDescription>
					</DialogHeader>
					<Field className="gap-2">
						<FieldLabel htmlFor={field}>Name</FieldLabel>
						<Input
							id={field}
							autoComplete="off"
							autoFocus
							value={name}
							aria-invalid={refusal !== null}
							onChange={(event) => {
								setName(event.target.value);
								setRefusal(null);
							}}
						/>
					</Field>
					{refusal ? (
						<p role="alert" className="text-sm text-destructive">
							{refusal}
						</p>
					) : null}
					<DialogFooter>
						<DialogClose asChild>
							<Button type="button" variant="outline">
								Cancel
							</Button>
						</DialogClose>
						<Button type="submit" disabled={renaming}>
							Rename
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

/**
 * Deleting a Category, after Staff confirm how many Titles it comes off in a dialog. Each keeps
 * its other Categories in order.
 */
function DeleteCategory({ category }: { category: ListedCategory }) {
	const router = useRouter();
	const remove = useStaffFn(deleteCategory, "Couldn't delete the Category");
	const [open, setOpen] = useState(false);
	const [refusal, setRefusal] = useState<string | null>(null);
	const [deleting, setDeleting] = useState(false);
	return (
		<Dialog
			open={open}
			onOpenChange={(opening) => {
				setOpen(opening);
				setRefusal(null);
			}}
		>
			<DialogTrigger asChild>
				<Button type="button" variant="outline" size="sm">
					Delete…
				</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader destructive>
					<DialogTitle>Delete {category.name}?</DialogTitle>
					<DialogDescription>
						{category.titleCount === 0
							? "No Title is in it."
							: `It comes off ${formatTitleCount(category.titleCount)}, each keeping its other Categories in order.`}{" "}
						This can't be undone.
					</DialogDescription>
				</DialogHeader>
				{refusal ? (
					<p role="alert" className="text-sm text-destructive">
						{refusal}
					</p>
				) : null}
				<DialogFooter>
					<DialogClose asChild>
						<Button type="button" variant="outline">
							Cancel
						</Button>
					</DialogClose>
					<Button
						type="button"
						variant="destructive"
						disabled={deleting || refusal !== null}
						onClick={async () => {
							setDeleting(true);
							try {
								const outcome = await remove({ data: { id: category.id } });
								if (outcome?.deleted === false) {
									setRefusal(categoryRefused[outcome.reason]);
								} else if (outcome) {
									setOpen(false);
									toast.success("Category deleted");
									await router.invalidate();
								}
							} finally {
								setDeleting(false);
							}
						}}
					>
						Delete Category
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
