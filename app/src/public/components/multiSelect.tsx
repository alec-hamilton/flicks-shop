import { cn } from "cn";
import { useMultiSelect } from "#/shared/useMultiSelect";
import { CheckIcon, ChevronIcon, XCircleIcon } from "./icons";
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
 * list or by typing a few letters of each, up to `max` of them, in the old site's look: a bordered
 * box on layer2 showing a bordered box for each one picked, whose × removes it, or Any Category,
 * say, while none are. It does what any multi-select does (`useMultiSelect`).
 */
export function MultiSelect<Key extends string | number>({
	label,
	noun,
	picked,
	choices,
	max,
	onChange,
	className,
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
	/** For its label and box together. */
	className?: string;
}) {
	const multiSelect = useMultiSelect({
		noun,
		picked,
		choices,
		max,
		onChange,
	});

	return (
		<div className={cn("flex flex-col gap-1", className)}>
			<label htmlFor={multiSelect.trigger.id} className="text-sm">
				{label}
			</label>
			<Popover open={multiSelect.open} onOpenChange={multiSelect.onOpenChange}>
				<PopoverAnchor asChild>
					{/* The box takes its button's focus ring, as the box is what visitors see as the control. */}
					<div className="flex min-h-10 flex-wrap items-center gap-1 border bg-layer2 p-1 has-[[data-slot=multi-select-trigger]:focus-visible]:outline-3 has-[[data-slot=multi-select-trigger]:focus-visible]:outline-focus has-[[data-slot=multi-select-trigger]:focus-visible]:outline-solid">
						{picked.map((key) => (
							<button
								key={key}
								type="button"
								// On layer1, as chips on layer3 would read at under 4.5:1.
								className="flex items-center gap-2 border bg-layer1 py-0.5 pr-1.5 pl-2.5 text-left text-xs font-semibold hover:bg-hover"
								aria-label={`Remove ${multiSelect.name(key)}`}
								onClick={() => multiSelect.remove(key)}
							>
								{multiSelect.name(key)}
								<XCircleIcon className="size-4 shrink-0" />
							</button>
						))}
						<PopoverTrigger asChild>
							<button
								{...multiSelect.trigger}
								type="button"
								data-slot="multi-select-trigger"
								className={cn(
									"flex h-8 flex-1 items-center justify-between gap-2 px-2 text-left text-sm outline-hidden",
									// Room for Any Category, or else just its chevron beside the last one picked.
									picked.length === 0 ? "min-w-24" : "min-w-9",
								)}
							>
								<span className="truncate">
									{picked.length === 0 ? `Any ${noun}` : null}
								</span>
								<ChevronIcon className="size-5 shrink-0" />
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
											className="cursor-pointer text-sm"
										>
											{/* The old site's tick box, filled while picked. */}
											<span
												aria-hidden="true"
												className={cn(
													"flex size-4 shrink-0 items-center justify-center border",
													isPicked && "bg-foreground text-background",
												)}
											>
												{isPicked ? <CheckIcon className="size-3.5" /> : null}
											</span>
											<span>
												{choice.name}{" "}
												{choice.count !== undefined && !isPicked
													? `(${choice.count.toLocaleString("en-GB")})`
													: null}
											</span>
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
