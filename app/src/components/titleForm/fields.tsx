import type { AnyFieldApi } from "@tanstack/react-form";
import type { ReactNode } from "react";
import { MultiSelect } from "#/components/multiSelect";
import {
	Field,
	FieldError,
	FieldLabel,
	FieldLegend,
	FieldSet,
} from "#/components/ui/field";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import { choiceName } from "#/lib/format";
import type { CategoryChoice, Choice } from "#/server/staff/catalogue.server";

/**
 * The Countries a Title was made in, in no order, so shown by name, which Staff add to and remove
 * from. Every Title needs at least one.
 */
export function CountriesField({
	field,
	choices,
}: {
	field: AnyFieldApi;
	/** By name. */
	choices: Choice[];
}) {
	const codes: string[] = field.state.value;
	return (
		<MultiSelect
			label="Countries"
			noun="Country"
			picked={choices
				.filter((choice) => codes.includes(choice.code))
				.map((choice) => choice.code)}
			choices={choices.map((choice) => ({
				key: choice.code,
				name: choiceName(choice),
			}))}
			errors={field.state.meta.errors}
			onChange={(codes) => field.handleChange(codes)}
		/>
	);
}

/**
 * The Categories a Title is in, in order, the first its main one, which Staff add to and remove
 * from. Every Title needs at least one.
 */
export function CategoriesField({
	field,
	choices,
}: {
	field: AnyFieldApi;
	/** By name. */
	choices: CategoryChoice[];
}) {
	return (
		<MultiSelect
			label="Categories"
			noun="Category"
			picked={field.state.value}
			choices={choices.map((choice) => ({ key: choice.id, name: choice.name }))}
			hint="Type a few letters, then click or press Enter to add. Keep typing to add more. The first is the main Category. To change the order, remove it and add it again."
			errors={field.state.meta.errors}
			onChange={(ids) => field.handleChange(ids)}
		/>
	);
}

/**
 * A labelled drop-down for one of the form's fields, with its errors right under it. It holds ""
 * until Staff choose, and has no choice for none.
 */
export function SelectField({
	field,
	label,
	choices,
}: {
	field: AnyFieldApi;
	label: string;
	choices: Choice[];
}) {
	const errors: string[] = field.state.meta.errors;
	return (
		<Field data-invalid={errors.length > 0}>
			<FieldLabel htmlFor={field.name}>{label}</FieldLabel>
			<Select
				name={field.name}
				value={field.state.value}
				onValueChange={(value) => field.handleChange(value)}
			>
				<SelectTrigger
					id={field.name}
					aria-invalid={errors.length > 0}
					aria-describedby={
						errors.length > 0 ? `${field.name}-errors` : undefined
					}
					onBlur={field.handleBlur}
				>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{choices.map((choice) => (
						<SelectItem key={choice.code} value={choice.code}>
							{choiceName(choice)}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			<FieldError
				id={`${field.name}-errors`}
				errors={errors.map((message) => ({ message }))}
			/>
		</Field>
	);
}

/**
 * A short choice for one of the form's fields, such as a Certificate, picked with one click, with
 * its errors right under it. It holds "" until Staff pick one, and has no choice for none, so
 * clicking the picked one again keeps it picked.
 */
export function OneClickField({
	field,
	legend,
	choices,
}: {
	field: AnyFieldApi;
	legend: string;
	/** Each with its name for screen readers where its label doesn't say it, as stars don't. */
	choices: { value: string; label: ReactNode; name?: string }[];
}) {
	const legendId = `${field.name}-legend`;
	const errorsId = `${field.name}-errors`;
	const value: string = field.state.value;
	const errors: string[] = field.state.meta.errors;
	return (
		<FieldSet data-invalid={errors.length > 0} className="gap-2">
			<FieldLegend id={legendId} variant="label" className="mb-1">
				{legend}
			</FieldLegend>
			<ToggleGroup
				type="single"
				variant="outline"
				spacing={1.5}
				className="flex-wrap"
				aria-labelledby={legendId}
				aria-describedby={errors.length > 0 ? errorsId : undefined}
				value={value}
				onValueChange={(next) => {
					if (next) {
						field.handleChange(next);
					}
				}}
			>
				{choices.map((choice) => (
					<ToggleGroupItem
						key={choice.value}
						value={choice.value}
						aria-label={choice.name}
					>
						{choice.label}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
			<FieldError
				id={errorsId}
				errors={errors.map((message) => ({ message }))}
			/>
		</FieldSet>
	);
}
