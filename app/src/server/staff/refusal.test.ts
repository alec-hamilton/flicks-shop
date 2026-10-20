import { describe, expect, test } from "vitest";
import { isAccessRefusal, notSignedIn, notStaff } from "./refusal";

/**
 * Cloudflare Access's answer to a call to a Staff function with no sign-in, as the deployed admin
 * gives it to a call that says it's a script's: a sign-in page, refused with 401.
 */
function accessAnswer(status = 401): Response {
	return new Response("<!DOCTYPE html><title>Cloudflare Access</title>", {
		status,
		headers: {
			"Content-Type": "text/html; charset=UTF-8",
			"WWW-Authenticate":
				'Cloudflare-Access resource_metadata="https://admin.example.com/.well-known/cloudflare-access-protected-resource/_serverFn/staff"',
		},
	});
}

describe("a call Cloudflare Access refused itself", () => {
	test("is Access's 401, naming it as what to sign in with", () => {
		expect(isAccessRefusal(accessAnswer())).toBe(true);
	});

	test("whatever case it names Access in", () => {
		const answer = new Response(null, {
			status: 401,
			headers: { "WWW-Authenticate": "cloudflare-access" },
		});

		expect(isAccessRefusal(answer)).toBe(true);
	});

	test("isn't a Staff function's own refusal, which reached the function", () => {
		expect(isAccessRefusal(notSignedIn())).toBe(false);
		expect(isAccessRefusal(notStaff())).toBe(false);
	});

	test("isn't a 401 naming another way to sign in", () => {
		const answer = new Response(null, {
			status: 401,
			headers: { "WWW-Authenticate": 'Basic realm="Cloudflare-Access"' },
		});

		expect(isAccessRefusal(answer)).toBe(false);
	});

	test("isn't a 401 naming none", () => {
		expect(isAccessRefusal(new Response(null, { status: 401 }))).toBe(false);
	});

	test("isn't Access sending the call to its sign-in page", () => {
		expect(isAccessRefusal(accessAnswer(302))).toBe(false);
	});

	test("isn't an answer from the function", () => {
		const answer = new Response("{}", {
			headers: { "Content-Type": "application/json" },
		});

		expect(isAccessRefusal(answer)).toBe(false);
	});
});
