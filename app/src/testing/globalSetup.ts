import type { TestProject } from "vitest/node";
import { startThrowawayPostgres, stopThrowawayPostgres } from "./postgres";

declare module "vitest" {
	// biome-ignore lint/style/useConsistentTypeDefinitions: only an interface merges with the one it augments
	export interface ProvidedContext {
		/** The throwaway Supabase Postgres every test's database is cloned on. */
		postgres: { port: number };
	}
}

/** Starts one throwaway Supabase Postgres for the run, with the template database built. */
export default async function setup(project: TestProject) {
	const postgres = await startThrowawayPostgres();
	project.provide("postgres", { port: postgres.port });
	return () => stopThrowawayPostgres(postgres.containerId);
}
