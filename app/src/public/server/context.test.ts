import { expectTypeOf, test } from "vitest";
import type { VisitorContext } from "#/admin/testing/request";
import type { ServerContext } from "./context";

// Checked by `npm run typecheck`, not by running it: the test shop's visitor, written in admin code
// that can't import this site's, must stay what the public Worker gives a request.
test("a test shop's visitor gets what the public Worker gives a request", () => {
	expectTypeOf<VisitorContext>().toEqualTypeOf<ServerContext>();
});
