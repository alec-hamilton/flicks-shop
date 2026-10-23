import { staffFn } from "./staffFn";

/** Who is signed in to the admin: the Staff sign-in's name, or its email if it has none. */
export const currentStaff = staffFn({ method: "GET" }).handler(
	({ context }) => ({
		name: context.staff.name ?? context.staff.email,
	}),
);
