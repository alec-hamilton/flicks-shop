import { cn } from "cn";
import { useId } from "react";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "./ui/select";

/** A choice in a dropdown: its value, as the dropdown holds it, and its name, as visitors read it. */
export type Choice = { value: string; name: string };

/**
 * One of a list's choices, such as the sort browse lists Titles in, as the old site's dropdown
 * under its label: a box showing the chosen one, opening the list in the site's look, which works
 * as a select does, with the arrow keys, typing to jump to a choice, Enter and Escape.
 */
export function Dropdown({
	label,
	value,
	choices,
	onChange,
	className,
}: {
	label: string;
	/** The chosen one's value, one of the choices'. */
	value: string;
	/** Each by its value, which can't be "", with its name as visitors read it, in the list's order. */
	choices: Choice[];
	onChange: (value: string) => void;
	/** For its label and box together. */
	className?: string;
}) {
	const id = useId();
	return (
		<div className={cn("flex flex-col gap-1", className)}>
			<label htmlFor={id} className="text-sm">
				{label}
			</label>
			<Select value={value} onValueChange={onChange}>
				<SelectTrigger id={id}>
					<SelectValue>
						{choices.find((choice) => choice.value === value)?.name}
					</SelectValue>
				</SelectTrigger>
				<SelectContent>
					{choices.map((choice) => (
						<SelectItem key={choice.value} value={choice.value}>
							{choice.name}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</div>
	);
}
