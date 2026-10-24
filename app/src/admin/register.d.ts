import type { ServerContext } from "./server/context";

// The admin's request context, registered in the admin's program alone (tsconfig.json) and apart
// from server/context.ts, so a public test whose shop the admin's test helpers build doesn't
// register it beside the public website's.
//
// Start reads the request context's type through both packages' Register, and augmenting one
// doesn't reach the other: server functions read react-start's, the Worker's entry react-router's.
declare module "@tanstack/react-start" {
	// biome-ignore lint/style/useConsistentTypeDefinitions: only an interface merges with the one it augments
	interface Register {
		server: { requestContext: ServerContext };
	}
}

declare module "@tanstack/react-router" {
	// biome-ignore lint/style/useConsistentTypeDefinitions: only an interface merges with the one it augments
	interface Register {
		server: { requestContext: ServerContext };
	}
}
