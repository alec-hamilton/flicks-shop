// The Workers runtime module the Worker's entry reads its bindings from.
declare module "cloudflare:workers" {
	export const env: import("./server/context").Env;
}
