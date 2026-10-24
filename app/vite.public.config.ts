import { siteConfig } from "./vite.site.ts";

// The public website's Worker (ADR-0011): `vite dev --config vite.public.config.ts` and the like.
export default siteConfig("public");
