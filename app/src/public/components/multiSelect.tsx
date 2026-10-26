import { useMultiSelect } from "#/shared/useMultiSelect";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "./ui/command";
import {
	Popover,
	PopoverAnchor,
	PopoverContent,
	PopoverTrigger,
} from "./ui/popover";

/**
 * Some of a list's choices, such as the Categories browse filters by, which visitors pick from the
 * list or by typing a few letters of each, up to `max` of them: a box showing a button for each
 * one picked, which removes it, or Any Category, say, while none are. It does what any
 * multi-select does (`useMultiSelect`).
 */
export function MultiSelect<Key extends string | number>({
	label,
	noun,
	picked,
	choices,
	max,
	onChange,
}: {
	label: string;
	/** What one choice is called, Category, as the box and search say. */
	noun: string;
	/** The keys of those picked, in the order shown. */
	picked: Key[];
	/**
	 * Each by its key, with its name as visitors read it, in the order the list shows them, and how
	 * many results picking it would give, if counted: one that would give none is left out of the
	 * list, unless it's picked.
	 */
	choices: { key: Key; name: string; count?: number }[];
	/** The most that can be picked, if any. */
	max?: number;
	onChange: (picked: Key[]) => void;
}) {
	const multiSelect = useMultiSelect({
		noun,
		picked,
		choices,
		max,
		onChange,
	});

	return (
		<div className="flex flex-col">
			<label htmlFor={multiSelect.trigger.id}>{label}</label>
			<Popover open={multiSelect.open} onOpenChange={multiSelect.onOpenChange}>
				<PopoverAnchor asChild>
					<div className="flex min-h-9 flex-wrap items-center gap-1 border p-1">
						{picked.map((key) => (
							<button
								key={key}
								type="button"
								className="border px-2"
								aria-label={`Remove ${multiSelect.name(key)}`}
								onClick={() => multiSelect.remove(key)}
							>
								{multiSelect.name(key)} <span aria-hidden="true">×</span>
							</button>
						))}
						<PopoverTrigger asChild>
							<button
								{...multiSelect.trigger}
								type="button"
								className="flex min-w-40 flex-1 items-center justify-between gap-2 px-1 text-left"
							>
								<span>{picked.length === 0 ? `Any ${noun}` : null}</span>
								<span aria-hidden="true">▾</span>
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
							<p className="px-2 pt-2 text-sm">
								Up to {max} at once: remove one to choose another.
							</p>
						) : null}
						<CommandList>
							<CommandEmpty>
								No {noun} found for “{multiSelect.search.value}”.
							</CommandEmpty>
							<CommandGroup key={multiSelect.listKey}>
								{choices.map((choice) => {
									const isPicked = multiSelect.isPicked(choice.key);
									if (choice.count === 0 && !isPicked) {
										return null;
									}
									return (
										<CommandItem
											key={choice.key}
											value={String(choice.key)}
											keywords={[choice.name]}
											disabled={multiSelect.full && !isPicked}
											onSelect={() => multiSelect.toggle(choice.key)}
										>
											<span aria-hidden="true" className="w-4 shrink-0">
												{isPicked ? "✓" : null}
											</span>
											{choice.name}{" "}
											{choice.count !== undefined && !isPicked ? (
												<span className="text-gray-600">
													({choice.count.toLocaleString("en-GB")})
												</span>
											) : null}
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
		</div>
	);
}
