/** What the Worker gives every request: its bindings and settings, and the time. */
export type ServerContext = {
	env: Env;
	/** Now. Tests fix it. */
	now: () => Date;
};

/** The Worker's bindings and settings (wrangler.jsonc, and `.dev.vars` in development). */
export type Env = {
	/**
	 * The `shop_staff` connection (ADR-0005): Hyperdrive with caching off in production, straight
	 * to the dev target in development. Only Staff server code reads it.
	 */
	SHOP_STAFF_DB: { connectionString: string };
	/** The Cloudflare Access team domain that signs Staff in, e.g. https://flicks.cloudflareaccess.com. */
	CF_ACCESS_TEAM_DOMAIN?: string;
	/** The Application Audience (AUD) tag of the admin's Access application. */
	CF_ACCESS_AUD?: string;
	/**
	 * Development only: the Staff file's email to sign in as on the dev server, where Cloudflare
	 * Access isn't in front. Ignored by every build.
	 */
	LOCAL_STAFF_EMAIL?: string;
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
