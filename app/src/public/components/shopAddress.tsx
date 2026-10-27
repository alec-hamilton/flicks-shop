import { contactDetails } from "../lib/shop";

/** The shop's postal address, a line each. */
export function ShopAddress() {
	return (
		<address className="whitespace-pre-line not-italic">
			{contactDetails.address.text}
		</address>
	);
}
