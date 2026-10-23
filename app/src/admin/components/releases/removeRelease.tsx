import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "#/admin/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "#/admin/components/ui/dialog";
import { useStaffFn } from "#/admin/components/useStaffFn";
import { choiceName } from "#/admin/lib/format";
import { removeRelease } from "#/admin/server/staff/releases";
import type {
	ReleaseRemoved,
	TitleRelease,
} from "#/admin/server/staff/releases.server";

/** Why removing a Release was refused, as Staff read it. */
const releaseNotRemoved: Record<
	Exclude<ReleaseRemoved, { removed: true }>["reason"],
	string
> = {
	hasCopies: "It has Copies now, so it can't be removed.",
	noSuchRelease: "That Release is no longer in the catalogue.",
};

/** Removing a Release with no Copies, added by mistake, after Staff confirm it in a dialog. */
export function RemoveRelease({
	titleNumber,
	release,
}: {
	titleNumber: number;
	release: TitleRelease;
}) {
	const router = useRouter();
	const remove = useStaffFn(removeRelease, "Couldn't remove the Release");
	const [open, setOpen] = useState(false);
	const [refusal, setRefusal] = useState<string | null>(null);
	const [removing, setRemoving] = useState(false);
	return (
		<Dialog
			open={open}
			onOpenChange={(opening) => {
				setOpen(opening);
				setRefusal(null);
			}}
		>
			<DialogTrigger asChild>
				<Button type="button" variant="outline">
					Remove Release…
				</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader destructive>
					<DialogTitle>
						Remove the {choiceName(release.format)} Release?
					</DialogTitle>
					<DialogDescription>
						It has no Copies, so it goes completely. You can add a Release in
						this Format again later.
					</DialogDescription>
				</DialogHeader>
				{refusal ? (
					<p role="alert" className="text-sm text-destructive">
						{refusal}
					</p>
				) : null}
				<DialogFooter>
					<DialogClose asChild>
						<Button type="button" variant="outline">
							Cancel
						</Button>
					</DialogClose>
					<Button
						type="button"
						variant="destructive"
						disabled={removing || refusal !== null}
						onClick={async () => {
							setRemoving(true);
							try {
								const outcome = await remove({
									data: { titleNumber, formatCode: release.format.code },
								});
								if (outcome?.removed === false) {
									setRefusal(releaseNotRemoved[outcome.reason]);
								} else if (outcome) {
									setOpen(false);
									toast.success("Release removed");
									await router.invalidate();
								}
							} finally {
								setRemoving(false);
							}
						}}
					>
						Remove Release
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
