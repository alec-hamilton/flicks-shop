/** What the public Worker gives every request: its one binding and the request's time. */
export type ServerContext = {
	env: Env;
	/** When the request was made: one time for the whole request. Tests fix it. */
	now: () => Date;
};

/** The public Worker's bindings (wrangler.public.jsonc): only the catalogue's connection. */
export type Env = {
	/**
	 * The `catalogue_reader` connection (ADR-0005, ADR-0011): Hyperdrive with query caching on in
	 * production, straight to the dev target in development.
	 */
	CATALOGUE_DB: { connectionString: string };
};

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
