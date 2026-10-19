import { CheckIcon, ChevronDownIcon, XIcon } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "#/components/ui/command";
import { Field, FieldDescription, FieldLabel } from "#/components/ui/field";
import {
	Popover,
	PopoverAnchor,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover";
import { cn } from "#/lib/utils";
import type { CategoryChoice } from "#/server/staff/catalogue.server";

/**
 * The Categories a Title is in, in order, which Staff pick by typing a few letters of each: chips
 * numbered in the order picked, the first the main Category, each with an × that removes it. Staff
 * change the order by removing one and adding it again, at the end.
 */
export function CategoriesSelect({
	ids,
	choices,
	onChange,
}: {
	/** The Categories picked, by number, in order. */
	ids: number[];
	/** By name. */
	choices: CategoryChoice[];
	onChange: (ids: number[]) => void;
}) {
	const [open, setOpen] = useState(false);
	const [search, setSearch] = useState("");
	const triggerRef = useRef<HTMLButtonElement>(null);
	const searchRef = useRef<HTMLInputElement>(null);
	const triggerId = useId();
	const hintId = useId();
	const byId = new Map(choices.map((choice) => [choice.id, choice.name]));
	const name = (id: number) => byId.get(id) ?? "Unknown Category";

	function toggle(id: number) {
		onChange(
			ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id],
		);
		setSearch("");
	}

	return (
		<Field>
			<FieldLabel htmlFor={triggerId}>Categories</FieldLabel>
			<Popover
				open={open}
				onOpenChange={(open) => {
					setOpen(open);
					if (!open) {
						setSearch("");
					}
				}}
			>
				<PopoverAnchor asChild>
					<div className="flex min-h-9 w-full flex-wrap items-center gap-1 rounded-md border border-input bg-transparent p-1 shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 dark:bg-input/30">
						{ids.map((id, index) => (
							<Badge key={id} variant="secondary" className="pr-0.5">
								<span className="text-muted-foreground tabular-nums">
									{index + 1}.
								</span>
								{name(id)}
								<Button
									type="button"
									variant="ghost"
									size="icon-xs"
									className="size-5 rounded-full hover:bg-background"
									aria-label={`Remove ${name(id)}`}
									onClick={() => {
										onChange(ids.filter((other) => other !== id));
										triggerRef.current?.focus();
									}}
								>
									<XIcon />
								</Button>
							</Badge>
						))}
						<PopoverTrigger asChild>
							<button
								ref={triggerRef}
								id={triggerId}
								type="button"
								aria-describedby={hintId}
								className="flex h-7 min-w-40 flex-1 items-center justify-between gap-2 rounded-sm px-2 text-left text-sm outline-none"
								onKeyDown={(event) => {
									// Typing on it starts the search, as its placeholder says.
									if (
										event.key.length === 1 &&
										event.key !== " " &&
										!event.ctrlKey &&
										!event.metaKey &&
										!event.altKey
									) {
										event.preventDefault();
										setSearch(event.key);
										setOpen(true);
									}
								}}
							>
								<span className="text-muted-foreground">
									{ids.length === 0 ? "Type to find a Category" : null}
								</span>
								<ChevronDownIcon className="size-4 shrink-0 opacity-50" />
							</button>
						</PopoverTrigger>
					</div>
				</PopoverAnchor>
				<PopoverContent
					align="start"
					className="w-(--radix-popover-trigger-width) p-0"
					onOpenAutoFocus={(event) => {
						// Radix would select what's typed, so the next letter would replace it.
						event.preventDefault();
						const input = searchRef.current;
						input?.focus();
						input?.setSelectionRange(input.value.length, input.value.length);
					}}
				>
					<Command filter={categoryMatch}>
						<CommandInput
							ref={searchRef}
							aria-label="Find a Category"
							placeholder="Type to find a Category"
							value={search}
							onValueChange={setSearch}
							onKeyDown={(event) => {
								if (
									event.key === "Backspace" &&
									search === "" &&
									ids.length > 0
								) {
									onChange(ids.slice(0, -1));
								}
							}}
						/>
						<CommandList>
							<CommandEmpty>
								No Category has “{search}” in its name.
							</CommandEmpty>
							<CommandGroup>
								{choices.map((choice) => {
									const picked = ids.includes(choice.id);
									return (
										<CommandItem
											key={choice.id}
											value={String(choice.id)}
											keywords={[choice.name]}
											onSelect={() => toggle(choice.id)}
										>
											<span
												aria-hidden="true"
												className={cn(
													"flex size-4 shrink-0 items-center justify-center rounded-sm border",
													picked
														? "border-primary bg-primary"
														: "border-foreground/30",
												)}
											>
												{picked ? (
													<CheckIcon className="size-3 text-primary-foreground" />
												) : null}
											</span>
											{choice.name}
											{picked ? (
												<span className="sr-only">, picked</span>
											) : null}
										</CommandItem>
									);
								})}
							</CommandGroup>
						</CommandList>
					</Command>
				</PopoverContent>
			</Popover>
			<FieldDescription id={hintId}>
				Type a few letters, then click or press Enter to add. Keep typing to add
				more. The first is the main Category. To change the order, remove it and
				add it again.
			</FieldDescription>
		</Field>
	);
}

/**
 * How well a Category matches what Staff typed, ignoring case and accents, for the list to show
 * the best first: one whose name starts with it, then one with a word that does, then one with it
 * inside a word, and not one without it at all.
 */
function categoryMatch(
	_value: string,
	search: string,
	keywords: string[] = [],
): number {
	const name = foldedForSearch(keywords.join(" "));
	const typed = foldedForSearch(search.trim());
	if (name.startsWith(typed)) {
		return 1;
	}
	if (!name.includes(typed)) {
		return 0;
	}
	return name.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(typed))
		? 0.75
		: 0.5;
}

/** Text as searching compares it: lower case, without accents. */
function foldedForSearch(text: string): string {
	return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
