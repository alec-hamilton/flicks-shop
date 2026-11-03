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
import { useMultiSelect } from "#/shared/useMultiSelect";

/**
 * Some of a list's choices, such as a Title's Categories, which Staff pick by typing a few letters
 * of each, in a Windows 95 combo box: small raised buttons for those picked, each with an × that
 * removes it. It does what any multi-select does (`useMultiSelect`).
 */
export function MultiSelect<Key extends string | number>({
	label,
	noun,
	picked,
	choices,
	max,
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
	/** The most that can be picked, if any. */
	max?: number;
	/** Shown under it. */
	hint?: string;
	/** What's wrong with what's picked, shown under it. */
	errors?: string[];
	onChange: (picked: Key[]) => void;
}) {
	const multiSelect = useMultiSelect({
		noun,
		picked,
		choices,
		max,
		hint,
		errors,
		onChange,
	});

	return (
		<Field data-invalid={errors.length > 0}>
			<FieldLabel htmlFor={multiSelect.trigger.id}>{label}</FieldLabel>
			<Popover open={multiSelect.open} onOpenChange={multiSelect.onOpenChange}>
				<PopoverAnchor asChild>
					<div className="flex min-h-9 w-full flex-wrap items-center gap-1 bg-canvas p-1 bevel-field">
						{picked.map((key) => (
							<span
								key={key}
								className="inline-flex h-7 items-center gap-1 bg-material pr-1 pl-2 whitespace-nowrap bevel-raised"
							>
								{multiSelect.name(key)}
								<Button
									type="button"
									variant="ghost"
									size="icon-xs"
									className="size-5"
									aria-label={`Remove ${multiSelect.name(key)}`}
									onClick={() => multiSelect.remove(key)}
								>
									<CloseGlyph scale={1} />
								</Button>
							</span>
						))}
						<PopoverTrigger asChild>
							<button
								{...multiSelect.trigger}
								type="button"
								className="flex h-7 min-w-40 flex-1 items-center justify-between gap-2 pl-1.5 text-left outline-none focus-visible:focus-dotted focus-visible:outline-offset-[-2px]"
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
					onOpenAutoFocus={multiSelect.onOpenAutoFocus}
				>
					<Command filter={multiSelect.filter}>
						<CommandInput
							{...multiSelect.search}
							aria-label={`Find a ${noun}`}
							placeholder={`Type to find a ${noun}`}
						/>
						{multiSelect.full ? (
							<p className="px-2 pt-2">
								Up to {max} at once: remove one to choose another.
							</p>
						) : null}
						<CommandList>
							<CommandEmpty>
								No {noun} has “{multiSelect.search.value}” in its name.
							</CommandEmpty>
							<CommandGroup key={multiSelect.listKey}>
								{choices.map((choice) => {
									const isPicked = multiSelect.isPicked(choice.key);
									return (
										<CommandItem
											key={choice.key}
											value={String(choice.key)}
											keywords={[choice.name]}
											disabled={multiSelect.full && !isPicked}
											onSelect={() => multiSelect.toggle(choice.key)}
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
				id={multiSelect.errorsId}
				errors={errors.map((message) => ({ message }))}
			/>
			{hint ? (
				<FieldDescription id={multiSelect.hintId}>{hint}</FieldDescription>
			) : null}
		</Field>
	);
}
