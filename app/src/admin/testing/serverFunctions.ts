/** A server function, as Start compiles one for the server. */
export type ServerFunction = ((options: {
	data?: unknown;
}) => Promise<unknown>) & {
	method: string;
};

/** A server function a module exports. */
export type FoundServerFunction = {
	/** How tests name it: its export and its module, as `findMember in /src/admin/server/staff/members.ts`. */
	label: string;
	/** Its module's path in the app, as `/src/admin/server/staff/members.ts`. */
	file: string;
	serverFunction: ServerFunction;
};

/**
 * Every server function these modules export, as `import.meta.glob` gives them, eagerly, by path:
 * so a test finds a function added later without listing it.
 */
export function serverFunctionsIn(
	modules: Record<string, Record<string, unknown>>,
): FoundServerFunction[] {
	return Object.entries(modules).flatMap(([file, module]) =>
		Object.entries(module)
			.filter(
				([, value]) =>
					typeof value === "function" &&
					Symbol.for("TSS_SERVER_FUNCTION") in value,
			)
			.map(([name, value]) => ({
				label: `${name} in ${file}`,
				file,
				serverFunction: value as ServerFunction,
			})),
	);
}

/** Whether a server function is the public website's, in src/public/, rather than a Staff function. */
export function isPublic({ file }: FoundServerFunction): boolean {
	return file.startsWith("/src/public/");
}
