import { useId, useRef, useState } from "react";
import { Button } from "#/admin/components/ui/button";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "#/admin/components/ui/command";
import {
	Field,
	FieldDescription,
	FieldError,
	FieldLabel,
} from "#/admin/components/ui/field";
import {
	ArrowDownGlyph,
	CheckGlyph,
	CloseGlyph,
} from "#/admin/components/ui/glyphs";
import {
	Popover,
	PopoverAnchor,
	PopoverContent,
	PopoverTrigger,
} from "#/admin/components/ui/popover";

/**
 * Some of a list's choices, such as a Title's Categories, which Staff pick by typing a few letters
 * of each, in a Windows 95 combo box: small raised buttons for those picked, each with an × that
 * removes it. A choice Staff add goes at the end of `picked`, and Backspace in an empty search
 * removes the last one shown.
 */
export function MultiSelect<Key extends string | number>({
	label,
	noun,
	picked,
	choices,
	hint,
	errors = [],
	onChange,
}: {
	label: string;
	/** What one choice is called, Category, as the search says. */
	noun: string;
	/** The keys of those picked, in the order shown. */
	picked: Key[];
	/** Each by its key, with its name as Staff read it, in the order the list shows them. */
	choices: { key: Key; name: string }[];
	/** Shown under it. */
	hint?: string;
	/** What's wrong with what's picked, shown under it. */
	errors?: string[];
	onChange: (picked: Key[]) => void;
}) {
	const [open, setOpen] = useState(false);
	const [search, setSearch] = useState("");
	const triggerRef = useRef<HTMLButtonElement>(null);
	const searchRef = useRef<HTMLInputElement>(null);
	const triggerId = useId();
	const hintId = useId();
	const errorsId = useId();
	const byKey = new Map(choices.map((choice) => [choice.key, choice.name]));
	const name = (key: Key) => byKey.get(key) ?? `Unknown ${noun}`;
	const describedBy = [
		errors.length > 0 ? errorsId : null,
		hint ? hintId : null,
	]
		.filter(Boolean)
		.join(" ");

	function toggle(key: Key) {
		onChange(
			picked.includes(key)
				? picked.filter((other) => other !== key)
				: [...picked, key],
		);
		setSearch("");
	}

	return (
		<Field data-invalid={errors.length > 0}>
			<FieldLabel htmlFor={triggerId}>{label}</FieldLabel>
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
					<div className="flex min-h-9 w-full flex-wrap items-center gap-1 bg-canvas p-1 bevel-field">
						{picked.map((key) => (
							<span
								key={key}
								className="inline-flex h-7 items-center gap-1 bg-material pr-1 pl-2 whitespace-nowrap bevel-raised"
							>
								{name(key)}
								<Button
									type="button"
									variant="ghost"
									size="icon-xs"
									className="size-5"
									aria-label={`Remove ${name(key)}`}
									onClick={() => {
										onChange(picked.filter((other) => other !== key));
										triggerRef.current?.focus();
									}}
								>
									<CloseGlyph scale={1} />
								</Button>
							</span>
						))}
						<PopoverTrigger asChild>
							<button
								ref={triggerRef}
								id={triggerId}
								type="button"
								aria-invalid={errors.length > 0}
								aria-describedby={describedBy || undefined}
								className="flex h-7 min-w-40 flex-1 items-center justify-between gap-2 pl-1.5 text-left outline-none focus-visible:focus-dotted focus-visible:outline-offset-[-2px]"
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
								<span className="text-bevel-dark">
									{picked.length === 0 ? `Type to find a ${noun}` : null}
								</span>
								<span
									aria-hidden="true"
									className="flex h-7 w-7 shrink-0 items-center justify-center bg-material text-foreground bevel-raised"
								>
									<ArrowDownGlyph />
								</span>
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
					<Command filter={nameMatch}>
						<CommandInput
							ref={searchRef}
							aria-label={`Find a ${noun}`}
							placeholder={`Type to find a ${noun}`}
							value={search}
							onValueChange={setSearch}
							onKeyDown={(event) => {
								if (
									event.key === "Backspace" &&
									search === "" &&
									picked.length > 0
								) {
									onChange(picked.slice(0, -1));
								}
							}}
						/>
						<CommandList>
							<CommandEmpty>
								No {noun} has “{search}” in its name.
							</CommandEmpty>
							<CommandGroup>
								{choices.map((choice) => {
									const isPicked = picked.includes(choice.key);
									return (
										<CommandItem
											key={choice.key}
											value={String(choice.key)}
											keywords={[choice.name]}
											onSelect={() => toggle(choice.key)}
										>
											<span
												aria-hidden="true"
												className="flex size-[18px] shrink-0 items-center justify-center bg-canvas text-foreground bevel-status"
											>
												{isPicked ? <CheckGlyph scale={1.5} /> : null}
											</span>
											{choice.name}
											{isPicked ? (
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
			<FieldError
				id={errorsId}
				errors={errors.map((message) => ({ message }))}
			/>
			{hint ? <FieldDescription id={hintId}>{hint}</FieldDescription> : null}
		</Field>
	);
}

/**
 * How well a choice matches what Staff typed, ignoring case and accents, for the list to show the
 * best first: one whose name starts with it, then one with a word that does, then one with it
 * inside a word, and not one without it at all.
 */
function nameMatch(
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
