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
