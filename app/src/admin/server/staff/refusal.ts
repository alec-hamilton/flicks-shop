/** What a Staff function refuses a request without a valid Cloudflare Access sign-in with. */
export function notSignedIn(): Response {
	return new Response("Sign in through Cloudflare Access to use the admin.", {
		status: 401,
	});
}

/** What a Staff function refuses anyone signed in who isn't an active Staff sign-in with. */
export function notStaff(): Response {
	return new Response("Only active Staff can use the admin.", { status: 403 });
}

/** Whether a Staff function refused the request for who sent it, rather than failing. */
export function isStaffRefusal(error: unknown): error is Response {
	return (
		error instanceof Response && (error.status === 401 || error.status === 403)
	);
}

/**
 * Whether Cloudflare Access answered a call to a Staff function itself, for want of a sign-in, so
 * the call never reached the function: as when the sign-in ends while a page is open. Told by the
 * 401 naming Access as what to sign in with. Access answers a call that says it's a script's, by
 * `X-Requested-With`, so; any other, it sends to its sign-in page, which a script can't follow.
 */
export function isAccessRefusal(response: Response): boolean {
	return (
		response.status === 401 &&
		/^\s*Cloudflare-Access(\s|,|$)/i.test(
			response.headers.get("WWW-Authenticate") ?? "",
		)
	);
}
