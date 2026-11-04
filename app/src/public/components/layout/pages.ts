/** The site's pages, at their old addresses where the old site had them. */
const pages = {
	browse: { to: "/browse", name: "Browse" },
	cinemas: { to: "/cinemas", name: "Cinemas" },
	contact: { to: "/contact", name: "Contact" },
	rentLocally: { to: "/rentals/rent-locally", name: "Rent locally" },
	rentByPost: { to: "/rentals/rent-by-post", name: "Rent by post" },
	theShop: { to: "/about/the-shop", name: "The shop" },
	faqs: { to: "/about/faqs", name: "FAQs" },
	privacyNotice: { to: "/privacy", name: "Privacy notice" },
} as const;

/** One of the site's pages. */
export type Page = (typeof pages)[keyof typeof pages];

/** The header's pages that are links of their own, not in a menu. */
export const ownLinks = [pages.browse, pages.cinemas, pages.contact];

export const rentals = [pages.rentLocally, pages.rentByPost];

export const about = [pages.theShop, pages.faqs];

/** The site's pages, as its header groups them: on their own, then in its menus. */
export const navigation = [
	{ group: null, links: ownLinks },
	{ group: "Rentals", links: rentals },
	{ group: "About", links: about },
];

export const usefulLinks = [pages.browse, pages.cinemas, ...rentals];

/** The footer's About box: the About menu's pages and the Privacy notice. */
export const aboutInFooter = [...about, pages.privacyNotice];
