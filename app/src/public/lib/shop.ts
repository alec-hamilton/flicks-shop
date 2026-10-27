/** The public website's own address, at which robots.txt and the sitemap give its pages. */
export const websiteUrl = "https://20thcenturyflicks.co.uk";

/** Where visitors book one of the shop's cinemas. */
export const cinemaBookingUrl = "https://20thcenturyflicks.as.me";

/** Where visitors buy a gift voucher. */
export const voucherUrl =
	"https://giftup.app/place-order/00268be0-ee11-4dff-acf0-4db8964134ab?platform=hosted";

/** Where Members top up their Balance online to rent locally, such as from the dropbox. */
export const topUpUrl = "https://buy.stripe.com/9B67sL3ugbw69sK5otbwk01";

/** Where Members top up their Balance online to rent by post. */
export const postalTopUpUrl = "https://buy.stripe.com/eVq8wP6Gsas20WedUZbwk00";

/** How to reach the shop, each with what it's called, how it's written and where it links. */
export const contactDetails = {
	phone: { name: "Phone", text: "0117 9258 432", href: "tel:01179258432" },
	textMessage: {
		name: "WhatsApp / SMS",
		text: "07823 870281",
		href: "tel:07823870281",
	},
	email: {
		name: "Email",
		text: "info@20thcenturyflicks.co.uk",
		href: "mailto:info@20thcenturyflicks.co.uk",
	},
	address: {
		name: "Address",
		text: "20th Century Flicks Ltd\n19 Christmas Steps\nBristol\nBS1 5BS",
		href: "https://goo.gl/maps/tDJJiF6kBiU7gPNK6",
	},
	what3words: {
		name: "what3words",
		text: "risk.actors.first",
		href: "https://w3w.co/risk.actors.first",
	},
};
