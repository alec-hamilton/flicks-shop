import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { isStaffRefusal } from "#/server/staff/refusal";

/**
 * A Staff function for a page to call, as `useServerFn` gives it, except that if the function
 * refuses Staff for who they are, it sends them to sign in again and resolves to undefined. Any
 * other failure rejects as before. Sending them is a convenience: the function refuses them
 * whatever the page does (ADR-0005).
 */
export function useStaffFn<Args extends unknown[], Result>(
	staffFn: (...args: Args) => Promise<Result>,
): (...args: Args) => Promise<Result | undefined> {
	const call = useServerFn(staffFn);
	const navigate = useNavigate();
	return async (...args) => {
		try {
			return await call(...args);
		} catch (error) {
			if (isStaffRefusal(error)) {
				await navigate({ to: "/admin/signed-out" });
				return undefined;
			}
			throw error;
		}
	};
}
