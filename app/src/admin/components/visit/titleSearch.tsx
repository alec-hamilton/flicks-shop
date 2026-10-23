import { useForm } from "@tanstack/react-form";
import { useRef, useState } from "react";
import { Button } from "#/admin/components/ui/button";
import {
	Field,
	FieldDescription,
	FieldLabel,
} from "#/admin/components/ui/field";
import { Input } from "#/admin/components/ui/input";
import { findTitleCopies } from "#/admin/server/staff/counter";
import type {
	TitleCopiesFound,
	TitleCopy,
	TitleWithCopies,
} from "#/admin/server/staff/counter.server";
import { useStaffFn } from "../useStaffFn";

/** What a search by Title found, with what was typed. */
type Results = { query: string; search: TitleCopiesFound };

/**
 * The search by Title, under the label box: the Titles typed, each with its Copies, for Staff to
 * pick the one in their hand by its label, when that can't be read or they'd rather search.
 * Picking one adds it as if its label were typed, and clears the search and its results, ready
 * for the next Title.
 */
export function TitleSearch({
	isGoingOut,
	onPick,
}: {
	/** Whether a Copy is going out on the visit already, so can't be picked again. */
	isGoingOut: (copyLabel: string) => boolean;
	/** Adds the Copy picked, by its label. */
	onPick: (copyLabel: string) => void;
}) {
	const find = useStaffFn(findTitleCopies, "Couldn't search for the Title");
	const [results, setResults] = useState<Results | null>(null);
	const box = useRef<HTMLInputElement>(null);
	const form = useForm({
		defaultValues: { query: "" },
		onSubmit: async ({ value }) => {
			if (value.query.trim() === "") {
				return;
			}
			setResults(null);
			const search = await find({ data: { query: value.query } });
			if (search !== undefined) {
				setResults({ query: value.query.trim(), search });
			}
		},
	});

	return (
		<div className="space-y-3">
			<form
				onSubmit={(event) => {
					event.preventDefault();
					void form.handleSubmit();
				}}
			>
				<form.Field name="query">
					{(field) => (
						<Field>
							<FieldLabel htmlFor={field.name} className="text-base">
								Rent out: search by Title
							</FieldLabel>
							<div className="flex gap-2">
								<Input
									ref={box}
									id={field.name}
									name={field.name}
									autoComplete="off"
									placeholder="e.g. third man or 1532"
									aria-describedby={`${field.name}-hint`}
									value={field.state.value}
									onBlur={field.handleBlur}
									onChange={(event) => field.handleChange(event.target.value)}
									className="h-14 text-xl md:text-xl"
								/>
								<form.Subscribe selector={(state) => state.isSubmitting}>
									{(isSubmitting) => (
										<Button
											type="submit"
											disabled={isSubmitting}
											className="h-14 px-6"
										>
											Search
										</Button>
									)}
								</form.Subscribe>
							</div>
							<FieldDescription id={`${field.name}-hint`}>
								By Title number or words of its name. Click a Copy's label to
								add it.
							</FieldDescription>
						</Field>
					)}
				</form.Field>
			</form>
			{results ? (
				<SearchResults
					{...results}
					isGoingOut={isGoingOut}
					onPick={(copyLabel) => {
						onPick(copyLabel);
						form.reset();
						setResults(null);
						box.current?.focus();
					}}
				/>
			) : null}
		</div>
	);
}

function SearchResults({
	query,
	search,
	isGoingOut,
	onPick,
}: Results & {
	isGoingOut: (copyLabel: string) => boolean;
	onPick: (copyLabel: string) => void;
}) {
	switch (search.found) {
		case "none":
			return <output className="block text-sm">No Title found.</output>;
		case "tooMany":
			return (
				<output className="block text-sm">
					Too many Titles match “{query}” to list. Add more of its name to
					narrow the search.
				</output>
			);
		case "titles":
			return (
				<ul className="space-y-3">
					{search.titles.map((title) => (
						<TitleFound
							key={title.titleNumber}
							title={title}
							isGoingOut={isGoingOut}
							onPick={onPick}
						/>
					))}
				</ul>
			);
	}
}

/** A Title the search found: its name, year and Title number, then its Copies' labels to pick. */
function TitleFound({
	title,
	isGoingOut,
	onPick,
}: {
	title: TitleWithCopies;
	isGoingOut: (copyLabel: string) => boolean;
	onPick: (copyLabel: string) => void;
}) {
	return (
		<li className="space-y-2">
			<h3>
				<span className="font-semibold">{title.titleName}</span>
				{title.yearMade === null ? null : ` (${title.yearMade})`}{" "}
				<span className="text-muted-foreground">{title.titleNumber}</span>
			</h3>
			<ul className="flex flex-wrap gap-2">
				{title.copies.map((copy) => {
					const goingOut = isGoingOut(copy.copyLabel);
					return (
						<li key={copy.copyLabel}>
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={goingOut}
								onClick={() => onPick(copy.copyLabel)}
							>
								{copy.copyLabel}
								<span className="text-muted-foreground">
									{copy.format}, {goingOut ? "Going out" : whereItIs(copy)}
								</span>
							</Button>
						</li>
					);
				})}
			</ul>
		</li>
	);
}

/** Whether a Copy is On the shelf or Out, or else its Copy state, as Staff read it. */
function whereItIs(copy: TitleCopy): string {
	switch (copy.is) {
		case "onTheShelf":
			return "On the shelf";
		case "out":
			return "Out";
		case "notInStock":
			return copy.copyState;
	}
}
