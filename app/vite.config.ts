import { siteConfig } from "./vite.site.ts";

// The admin's Worker, so `vite dev` and `vite build` mean the admin. The public website's is
// vite.public.config.ts.
export default siteConfig("admin");
