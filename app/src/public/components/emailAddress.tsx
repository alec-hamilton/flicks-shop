import { contactDetails } from "../lib/shop";

/**
 * The shop's email address, which may break after its @ where there's no room for it whole, as on
 * a 320px phone, rather than run out of its panel.
 */
export function EmailAddress() {
	const [mailbox, domain] = contactDetails.email.text.split("@");
	return (
		<>
			{mailbox}@<wbr />
			{domain}
		</>
	);
}
