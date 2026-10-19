import type { VariantProps } from "class-variance-authority";
import type { badgeVariants } from "#/components/ui/badge";
import type { CopyStateCode } from "#/lib/copyDetails";

/** The Badge a Copy state is shown with: in stock as usual, retired set aside, the rest wrong. */
export function copyStateVariant(
	state: CopyStateCode,
): VariantProps<typeof badgeVariants>["variant"] {
	switch (state) {
		case "in_stock":
			return "outline";
		case "retired":
			return "secondary";
		case "damaged":
		case "missing":
		case "stolen":
			return "destructive";
	}
}
