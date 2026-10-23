import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { failureToast } from "#/admin/lib/failure";
import { isStaffRefusal } from "#/admin/server/staff/refusal";

/**
 * A Staff function for a page to call, as `useServerFn` gives it, except that if the function
 * refuses Staff for who they are, it sends them to sign in again and resolves to undefined.
 * Sending them is a convenience: the function refuses them whatever the page does (ADR-0005).
 *
 * Given what failing means, such as "Couldn't save the Title", any other failure shows the error
 * toast headed with it, which stays until Staff close it, and resolves to undefined too. Without
 * it, any other failure rejects as before, for a page that says so itself. Refusals the function
 * returns as values aren't failures, so pages show them where they point.
 */
export function useStaffFn<Args extends unknown[], Result>(
	staffFn: (...args: Args) => Promise<Result>,
	failed?: string,
): (...args: Args) => Promise<Result | undefined> {
	const call = useServerFn(staffFn);
	const navigate = useNavigate();
	return async (...args) => {
		try {
			return await call(...args);
		} catch (error) {
			if (isStaffRefusal(error)) {
				await navigate({ to: "/signed-out" });
				return undefined;
			}
			if (failed === undefined) {
				throw error;
			}
			console.error(error);
			const { heading, message } = failureToast(failed, error);
			toast.error(heading, { description: message, duration: Infinity });
			return undefined;
		}
	};
}
