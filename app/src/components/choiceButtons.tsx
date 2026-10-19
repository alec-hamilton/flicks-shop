import type { ReactNode } from "react";
import { cn } from "#/lib/utils";

/**
 * A short list of choices picked with one click, such as a certificate or a Copy state: radio
 * buttons drawn as a row of buttons, so the arrow keys move between them as usual.
 */
export function ChoiceButtons<Value extends string>({
	name,
	legend,
	choices,
	value,
	onChange,
	disabled = false,
	describedBy,
}: {
	/** The radio group's name, unique on the page. */
	name: string;
	legend: ReactNode;
	choices: readonly { value: Value; label: ReactNode }[];
	/** The picked choice, or null if none is. */
	value: Value | null;
	onChange: (value: Value) => void;
	disabled?: boolean;
	/** The id of a hint about the choices. */
	describedBy?: string;
}) {
	return (
		<fieldset className="space-y-2" aria-describedby={describedBy}>
			<legend className="text-sm leading-none font-medium">{legend}</legend>
			<div className="flex flex-wrap gap-1.5">
				{choices.map((choice) => {
					const checked = choice.value === value;
					return (
						<label
							key={choice.value}
							className={cn(
								"inline-flex h-9 min-w-9 cursor-pointer items-center justify-center rounded-md border px-3 text-sm font-medium whitespace-nowrap transition-colors",
								"has-[:focus-visible]:border-ring has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
								checked
									? "border-primary bg-primary text-primary-foreground"
									: "bg-background hover:bg-accent hover:text-accent-foreground",
								disabled && "pointer-events-none opacity-50",
							)}
						>
							<input
								type="radio"
								className="sr-only"
								name={name}
								value={choice.value}
								checked={checked}
								disabled={disabled}
								onChange={() => onChange(choice.value)}
							/>
							{choice.label}
						</label>
					);
				})}
			</div>
		</fieldset>
	);
}
