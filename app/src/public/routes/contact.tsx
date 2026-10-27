import { createFileRoute } from "@tanstack/react-router";
import { ShopAddress } from "../components/shopAddress";
import { contactDetails } from "../lib/shop";

/**
 * The contact page, at its old address, with the old site's text: each way to reach the shop.
 * Built in advance, as a file.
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
			<h1 className="text-3xl font-bold">Contact us</h1>
			<dl className="mt-4 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2">
				{[phone, textMessage, email, address, what3words].map((detail) => (
					<div key={detail.name} className="contents">
						<dt>{detail.name}</dt>
						<dd>
							<a href={detail.href} className="underline">
								{detail === address ? <ShopAddress /> : detail.text}
							</a>
						</dd>
					</div>
				))}
			</dl>
		</>
	);
}
