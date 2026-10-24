import type { TestProject } from "vitest/node";
import { startThrowawayPostgres, stopThrowawayPostgres } from "./postgres";

/** Starts one throwaway Supabase Postgres for the run, with the template database built. */
export default async function setup(project: TestProject) {
	const postgres = await startThrowawayPostgres();
	project.provide("postgres", { port: postgres.port });
	return () => stopThrowawayPostgres(postgres.containerId);
}
