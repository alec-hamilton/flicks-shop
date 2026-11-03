import { useCloseNavMenu } from "#/admin/components/nav";
import { DropdownMenuItem } from "#/admin/components/ui/dropdown-menu";
import { Icon } from "#/admin/components/ui/icon";
import { useCatalogueSpreadsheetDownload } from "#/admin/components/useCatalogueSpreadsheetDownload";
import floppyDriveIcon from "#/admin/icons/floppy_drive_3_5.png";

/** The Catalogue menu's item downloading the catalogue spreadsheet. */
export function CatalogueSpreadsheetItem() {
	const { making, download } = useCatalogueSpreadsheetDownload();
	const close = useCloseNavMenu();
	return (
		<DropdownMenuItem
			// Its icon takes the gutter, as the pages' above it do.
			className="gap-2 pl-2"
			disabled={making}
			onSelect={(event) => {
				// The menu stays open, saying the spreadsheet's being made, until it's downloading.
				event.preventDefault();
				void download().then(close);
			}}
		>
			<Icon src={floppyDriveIcon} />
			{making ? "Making the spreadsheet…" : "Download catalogue CSV"}
		</DropdownMenuItem>
	);
}
