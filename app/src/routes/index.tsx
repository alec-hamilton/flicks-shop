import { createFileRoute, redirect } from "@tanstack/react-router";

/** The admin, until the public website moves into the app and takes its home page. */
export const Route = createFileRoute("/")({
	beforeLoad: () => {
		throw redirect({ to: "/admin" });
	},
});
