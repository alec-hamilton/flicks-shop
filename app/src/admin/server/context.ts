import type { TmdbClient } from "./tmdb";

/** What the Worker gives every request: its bindings and settings, the time, and TMDB. */
export type ServerContext = {
	env: Env;
	/** Now. Tests fix it. */
	now: () => Date;
	/** TMDB's API. Tests answer with recorded results instead. */
	tmdb: TmdbClient;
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
	 * Development only: one of the Staff file's emails, to sign in as on the dev server, where
	 * Cloudflare Access isn't in front. Ignored by every build.
	 */
	LOCAL_STAFF_EMAIL?: string;
	/** The API Read Access Token the TMDB lookup searches TMDB with: a Worker secret. */
	TMDB_READ_ACCESS_TOKEN?: string;
	/**
	 * The Backups bucket (ADR-0013), in R2's EU jurisdiction, which the status bar reads the last
	 * Backup's time from. In development, Wrangler's local bucket, which is empty.
	 */
	BACKUPS: BackupsBucket;
};

/** What the admin uses of the Backups bucket's R2 binding: listing what it holds. */
export type BackupsBucket = {
	/** Its objects, in order of key, up to a thousand: the bucket holds about 31. */
	list(): Promise<{ objects: { key: string; uploaded: Date }[] }>;
};
