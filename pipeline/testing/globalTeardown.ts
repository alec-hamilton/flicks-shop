import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

export default async function globalTeardown(): Promise<void> {
  const containerId = process.env.TEST_DATABASE_CONTAINER;
  if (containerId) {
    await run("docker", ["stop", containerId]);
  }
}
