import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, test } from "vitest";

const appRoot = path.resolve(import.meta.dirname, "..");

/**
 * What `npm run lint` makes of `source` as the file at `file`, a path in the app: whether it
 * passed, and the problems it reported. The file is written to a folder of its own in the app,
 * removed afterwards, since Biome doesn't report unfixable problems in source read from stdin.
 */
async function lint(
	file: string,
	source: string,
): Promise<{ passed: boolean; problems: string }> {
	const probe = await mkdtemp(path.join(appRoot, ".lint-probe-"));
	try {
		await mkdir(path.dirname(path.join(probe, file)), { recursive: true });
		await writeFile(path.join(probe, file), source);
		return await new Promise((resolve) => {
			execFile(
				path.join(appRoot, "node_modules", ".bin", "biome"),
				["lint", path.join(probe, file)],
				{ cwd: appRoot },
				(error, stdout, stderr) =>
					resolve({
						passed: error === null,
						problems: error ? `${stdout}${stderr}` : "",
					}),
			);
		});
	} finally {
		await rm(probe, { recursive: true, force: true });
	}
}

const importConnection = (from: string) =>
	`import { connectAsShopStaff } from "${from}";\nexport const connect = connectAsShopStaff;\n`;

describe("the shop_staff connection", () => {
	test.each([
		["a route", "src/routes/index.tsx", "#/server/staff/connection.server"],
		[
			"a component",
			"src/components/members.tsx",
			"../server/staff/connection.server.ts",
		],
		[
			"other server code",
			"src/server/catalogue.ts",
			"./staff/connection.server",
		],
		[
			"a route, by its built name",
			"src/routes/index.tsx",
			"#/server/staff/connection.server.js",
		],
	])("can't be imported by %s", async (_, file, from) => {
		const { passed, problems } = await lint(file, importConnection(from));

		expect(passed).toBe(false);
		expect(problems).toContain("lint/style/noRestrictedImports");
	});

	test.each([
		["src/server/staff/memberDirectory.server.ts", "./connection.server"],
		["src/server/staff/lists/overdue.server.ts", "../connection.server"],
		["src/server/staff/members.ts", "#/server/staff/connection.server"],
	])("can be imported by Staff server code in %s", async (file, from) => {
		expect(await lint(file, importConnection(from))).toEqual({
			passed: true,
			problems: "",
		});
	});
});

describe("type definitions", () => {
	test("are written with type, not interface", async () => {
		const { passed, problems } = await lint(
			"src/server/staff/members.ts",
			"export interface Shape {\n\tname: string;\n}\n",
		);

		expect(passed).toBe(false);
		expect(problems).toContain("lint/style/useConsistentTypeDefinitions");
	});

	test("pass the lint as types", async () => {
		expect(
			await lint(
				"src/server/staff/members.ts",
				"export type Shape = {\n\tname: string;\n};\n",
			),
		).toEqual({ passed: true, problems: "" });
	});
});
