import { type ComponentProps, type ReactNode, useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import { useStaffFn } from "#/components/useStaffFn";
import { catalogueSpreadsheet } from "#/server/staff/lists";

/**
 * Downloads the catalogue spreadsheet as it is now, for anyone who likes browsing the catalogue as
 * a list. The browser saves it from what the server sends, so no file is written anywhere but the
 * download.
 */
export function DownloadCatalogueSpreadsheet({
	label = "Download the catalogue spreadsheet",
	icon,
	variant = "outline",
	size,
}: {
	label?: string;
	/** Shown before the label, as a toolbar button's icon is. */
	icon?: ReactNode;
	variant?: ComponentProps<typeof Button>["variant"];
	size?: ComponentProps<typeof Button>["size"];
}) {
	const make = useStaffFn(catalogueSpreadsheet);
	const [making, setMaking] = useState(false);

	async function download() {
		setMaking(true);
		try {
			const spreadsheet = await make();
			if (spreadsheet === undefined) {
				return;
			}
			const url = URL.createObjectURL(
				new Blob([spreadsheet.csv], { type: "text/csv;charset=utf-8" }),
			);
			const link = document.createElement("a");
			link.href = url;
			link.download = spreadsheet.fileName;
			link.click();
			// Later, as some browsers drop a download whose address is let go as soon as it starts.
			setTimeout(() => URL.revokeObjectURL(url), 60_000);
		} catch (error) {
			console.error(error);
			toast.error("Couldn't make the catalogue spreadsheet. Try again.");
		} finally {
			setMaking(false);
		}
	}

	return (
		<Button
			type="button"
			variant={variant}
			size={size}
			disabled={making}
			onClick={() => void download()}
		>
			{icon}
			{making ? "Making the spreadsheet…" : label}
		</Button>
	);
}
