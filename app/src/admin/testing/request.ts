import { createServerEntry } from "@tanstack/react-start/server";
import { runWithStartContext } from "@tanstack/start-storage-context";
import type { ServerContext } from "#/admin/server/context";

export type TestRequest = {
	/** The Cf-Access-Jwt-Assertion header Cloudflare Access adds. None if not given. */
	accessToken?: string;
	/** What the Worker gives the request: the admin's, or the public website's for a visitor. */
	context: ServerContext | VisitorContext;
};

/**
 * What the public Worker gives a visitor's request, as `src/public/server/context.ts` has it,
 * which admin code can't import.
 */
export type VisitorContext = {
	env: { CATALOGUE_DB: { connectionString: string } };
	now: () => Date;
};

/**
 * Runs `call`, a server function called as server code calls one, inside a request: so the
 * function's middleware sees the request's headers and context and runs as it does for a call
 * from the browser. Start's request middleware, such as its CSRF check, isn't run.
 *
 * Start keeps the request in two async scopes: its request event, set up through its public
 * `createServerEntry`, and its start context, which has no public way in.
 */
export async function duringRequest<T>(
	{ accessToken, context }: TestRequest,
	call: () => Promise<T>,
): Promise<T> {
	const request = new Request("https://admin.test/_serverFn/test", {
		headers: accessToken ? { "Cf-Access-Jwt-Assertion": accessToken } : {},
	});
	let outcome: { value: T } | { error: unknown } | undefined;
	const entry = createServerEntry({
		fetch: async () => {
			try {
				outcome = {
					value: await runWithStartContext(
						{
							request,
							// As Start reads them when the app defines no start instance.
							startOptions: {},
							contextAfterGlobalMiddlewares: context,
							executedRequestMiddlewares: new Set(),
							handlerType: "serverFn",
							getRouter: () => {
								throw new Error("Server functions under test have no router.");
							},
						} as unknown as Parameters<typeof runWithStartContext>[0],
						call,
					),
				};
			} catch (error) {
				outcome = { error };
			}
			return new Response();
		},
	});
	await entry.fetch(request);
	if (outcome === undefined) {
		throw new Error("The request never ran.");
	}
	if ("error" in outcome) {
		throw outcome.error;
	}
	return outcome.value;
}
