import type { VariantProps } from "class-variance-authority";
import type { badgeVariants } from "#/admin/components/ui/badge";
import type { CopyStateCode } from "#/admin/lib/copyDetails";

/** The Badge a Copy state is shown with: in stock green, retired set aside, the rest wrong. */
export function copyStateVariant(
	state: CopyStateCode,
): VariantProps<typeof badgeVariants>["variant"] {
	switch (state) {
		case "in_stock":
			return "success";
		case "retired":
			return "muted";
		case "damaged":
		case "missing":
		case "stolen":
			return "destructive";
	}
}
