/**
 * For a detailed explanation regarding each configuration property, visit:
 * https://jestjs.io/docs/configuration
 */

import type { Config } from "jest";

const config: Config = {
  // Automatically clear mock calls, instances, contexts and results before every test
  clearMocks: true,

  // Starts one throwaway Supabase Postgres in Docker and builds it from the real migrations
  globalSetup: "<rootDir>/pipeline/testing/globalSetup.ts",
  globalTeardown: "<rootDir>/pipeline/testing/globalTeardown.ts",

  // Test files share that one database, so they must not run in parallel
  maxWorkers: 1,

  preset: "ts-jest",

  roots: ["<rootDir>/pipeline"],

  testEnvironment: "node",

  // Every test runs a full transform against the Docker database
  testTimeout: 60000,
};

export default config;
