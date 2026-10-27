// The path Start serves server functions under, which its build writes into the server's code for
// its own handler, where robots.txt reads it too. Start declares it only in its own source, not in
// the types it ships.
declare global {
	namespace NodeJS {
		// biome-ignore lint/style/useConsistentTypeDefinitions: only an interface merges with the one it augments
		interface ProcessEnv {
			TSS_SERVER_FN_BASE: string;
		}
	}
}

export {};
