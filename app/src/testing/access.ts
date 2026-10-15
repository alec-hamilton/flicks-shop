import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { exportJWK, generateKeyPair, SignJWT } from "jose";

/**
 * A fake Cloudflare Access: a team domain on 127.0.0.1 that publishes its signing key where
 * Access does, so the admin verifies test tokens exactly as it verifies real ones.
 */
export interface FakeAccess {
	/** What CF_ACCESS_TEAM_DOMAIN would be, and every token's issuer. */
	teamDomain: string;
	/** What CF_ACCESS_AUD would be. */
	audience: string;
}

const audience = "test-access-application-audience";

const accessKeys = await generateKeyPair("RS256");

/** A key Access never signs with, for forged tokens. */
const forgerKeys = await generateKeyPair("RS256");

const keyId = "test-access-key";

let started: Promise<FakeAccess> | undefined;

/** The fake Access, started once per test worker. */
export function fakeAccess(): Promise<FakeAccess> {
	started ??= startFakeAccess();
	return started;
}

async function startFakeAccess(): Promise<FakeAccess> {
	const certs = JSON.stringify({
		keys: [
			{
				...(await exportJWK(accessKeys.publicKey)),
				kid: keyId,
				alg: "RS256",
				use: "sig",
			},
		],
	});
	const server = createServer((request, response) => {
		if (request.url === "/cdn-cgi/access/certs") {
			response.writeHead(200, { "content-type": "application/json" });
			response.end(certs);
		} else {
			response.writeHead(404).end();
		}
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	server.unref();
	const { port } = server.address() as AddressInfo;
	return { teamDomain: `http://127.0.0.1:${port}`, audience };
}

export interface AccessTokenOptions {
	/** The email Access signed in. */
	email: string;
	/** When it was issued. It expires a day later. */
	issuedAt: Date;
	/** Defaults to the admin's Access application's. */
	audience?: string;
	/** A forged token is signed with a key Access never published. */
	forged?: boolean;
}

/** A Cloudflare Access token, as Access sends it in the Cf-Access-Jwt-Assertion header. */
export async function accessToken({
	email,
	issuedAt,
	audience: tokenAudience = audience,
	forged = false,
}: AccessTokenOptions): Promise<string> {
	const { teamDomain } = await fakeAccess();
	const issued = Math.floor(issuedAt.getTime() / 1000);
	return new SignJWT({ email, type: "app" })
		.setProtectedHeader({ alg: "RS256", kid: keyId })
		.setIssuer(teamDomain)
		.setAudience([tokenAudience])
		.setSubject(`access-user-${email}`)
		.setIssuedAt(issued)
		.setNotBefore(issued)
		.setExpirationTime(issued + 24 * 60 * 60)
		.sign(forged ? forgerKeys.privateKey : accessKeys.privateKey);
}
