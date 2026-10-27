import { createFileRoute } from "@tanstack/react-router";
import { ShopAddress } from "../components/shopAddress";
import { contactDetails } from "../lib/shop";

/**
 * The contact page, at its old address, with the old site's text, laid out as its page was: each
 * way to reach the shop on a line of its own, its name on the left and its link on the right, with
 * a faint rule under each. Built in advance, as a file.
 */
export const Route = createFileRoute("/contact")({
	// The old site's title and description.
	head: () => ({
		meta: [
			{ title: "Contact 20th Century Flicks" },
			{
				name: "description",
				content:
					"Contact 20th Century Flicks for any inquiries, bookings, or assistance. Reach out to us via phone, email, or visit our shop. We're happy to hear from you!",
			},
		],
	}),
	component: ContactPage,
});

const { phone, textMessage, email, address, what3words } = contactDetails;

function ContactPage() {
	return (
		<>
			<h1>Contact us</h1>
			<dl className="mt-6 flex flex-col gap-4 text-sm sm:text-base">
				{[phone, textMessage, email, address, what3words].map((detail) => (
					<div
						key={detail.name}
						className="flex justify-between gap-4 border-foreground/40 border-b pb-4"
					>
						<dt>{detail.name}</dt>
						<dd className="text-end">
							<a href={detail.href} className="underline">
								{detail === address ? (
									<ShopAddress />
								) : detail === email ? (
									<EmailAddress />
								) : (
									detail.text
								)}
							</a>
						</dd>
					</div>
				))}
			</dl>
		</>
	);
}

/**
 * The shop's email address, which may break after its @ where there's no room for it whole, as on
 * a 320px phone, rather than run out of its panel.
 */
function EmailAddress() {
	const [mailbox, domain] = email.text.split("@");
	return (
		<>
			{mailbox}@<wbr />
			{domain}
		</>
	);
}
