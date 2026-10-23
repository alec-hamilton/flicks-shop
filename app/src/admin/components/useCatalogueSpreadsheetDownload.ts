import { useState } from "react";
import { useStaffFn } from "#/admin/components/useStaffFn";
import { catalogueSpreadsheet } from "#/admin/server/staff/lists";

/**
 * Downloads the catalogue spreadsheet as it is now, for anyone who likes browsing the catalogue as
 * a list: `download`, and whether it's `making` the spreadsheet, which takes a moment, for what
 * starts it to say so. The browser saves it from what the server sends, so no file is written
 * anywhere but the download.
 */
export function useCatalogueSpreadsheetDownload(): {
	making: boolean;
	download: () => Promise<void>;
} {
	const make = useStaffFn(
		catalogueSpreadsheet,
		"Couldn't make the catalogue spreadsheet",
	);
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
		} finally {
			setMaking(false);
		}
	}

	return { making, download };
}
