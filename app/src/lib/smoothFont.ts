/** The cookie, as a browser sends it back, while the smooth font is chosen. */
const chosen = "font=smooth";

/**
 * Whether a browser chose the smooth font, from its cookies as a request's Cookie header or
 * `document.cookie` lists them: "name=value", separated by semicolons.
 */
export function smoothFontChosen(cookies: string): boolean {
	return cookies.split(";").some((cookie) => cookie.trim() === chosen);
}

/**
 * The cookie that keeps a browser's choice, for `document.cookie`: for every page, and for 400
 * days, the longest Chrome keeps one. Turning the smooth font off removes it, as the pixel font is
 * the default. Not Secure, as Safari won't keep a Secure cookie from the dev server's
 * http://localhost, and it holds nothing secret.
 */
export function smoothFontCookie(on: boolean): string {
	return on
		? `${chosen}; Path=/; Max-Age=34560000; SameSite=Lax`
		: "font=; Path=/; Max-Age=0; SameSite=Lax";
}
