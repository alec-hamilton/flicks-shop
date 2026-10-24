import { createRemoteJWKSet, errors, jwtVerify } from "jose";
import type { Env } from "../context";
import type { ShopStaffDatabase } from "./connection.server";

/** Each team domain's signing keys, fetched from where Access publishes them and kept between requests. */
const signingKeys = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function signingKeysOf(teamDomain: string) {
	let keys = signingKeys.get(teamDomain);
	if (!keys) {
		keys = createRemoteJWKSet(new URL("/cdn-cgi/access/certs", teamDomain));
		signingKeys.set(teamDomain, keys);
	}
	return keys;
}

/**
 * The email the request is signed in with, lowercased, or null if it isn't signed in.
 *
 * That is the email Cloudflare Access vouches for, in the token it adds to every request it lets
 * through, if the team domain signed it for the admin's Access application and it hasn't expired.
 *
 * Or local sign-in, on the dev server, where Access isn't in front: one of the Staff file's emails,
 * in LOCAL_STAFF_EMAIL. Only under `import.meta.env.DEV`, which Vite makes false in production
 * builds, and only where no Access application is set up, so not even a development build behind
 * Access uses it.
 */
export async function signedInEmail(
	request: Request,
	env: Env,
	now: Date,
): Promise<string | null> {
	const teamDomain = env.CF_ACCESS_TEAM_DOMAIN;
	const audience = env.CF_ACCESS_AUD;
	if (
		import.meta.env.DEV &&
		env.LOCAL_STAFF_EMAIL &&
		!teamDomain &&
		!audience
	) {
		return env.LOCAL_STAFF_EMAIL.toLowerCase();
	}
	const token = request.headers.get("Cf-Access-Jwt-Assertion");
	if (!token || !teamDomain || !audience) {
		return null;
	}
	try {
		const { payload } = await jwtVerify(token, signingKeysOf(teamDomain), {
			issuer: teamDomain,
			audience,
			algorithms: ["RS256"],
			currentDate: now,
		});
		return typeof payload.email === "string"
			? payload.email.toLowerCase()
			: null;
	} catch (error) {
		if (error instanceof errors.JOSEError) {
			return null;
		}
		throw error;
	}
}

/** The active Staff sign-in with this email, if there is one. */
export function activeStaff(db: ShopStaffDatabase, email: string) {
	return db
		.selectFrom("shop.staff")
		.select(["email", "name"])
		.where("email", "=", email)
		.where("active", "=", true)
		.executeTakeFirst();
}
