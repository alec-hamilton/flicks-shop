import { useCloseNavMenu } from "#/admin/components/nav";
import { DropdownMenuItem } from "#/admin/components/ui/dropdown-menu";
import { useCatalogueSpreadsheetDownload } from "#/admin/components/useCatalogueSpreadsheetDownload";

/** The Catalogue menu's item downloading the catalogue spreadsheet. */
export function CatalogueSpreadsheetItem() {
	const { making, download } = useCatalogueSpreadsheetDownload();
	const close = useCloseNavMenu();
	return (
		<DropdownMenuItem
			// Its text lines up with the pages' above it, past their icons.
			className="pl-10"
			disabled={making}
			onSelect={(event) => {
				// The menu stays open, saying the spreadsheet's being made, until it's downloading.
				event.preventDefault();
				void download().then(close);
			}}
		>
			{making ? "Making the spreadsheet…" : "Download catalogue CSV"}
		</DropdownMenuItem>
	);
}
