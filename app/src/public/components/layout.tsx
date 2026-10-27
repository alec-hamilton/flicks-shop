import { type ReactNode, useState } from "react";
import { Footer } from "./layout/footer";
import { Header } from "./layout/header";

/**
 * Every page: the site's header, the page in its bordered panel, and its footer with the shop's
 * details. While the phone menu covers them, the page and its footer can't be reached.
 */
export function Layout({ children }: { children: ReactNode }) {
	const [phoneMenuOpen, setPhoneMenuOpen] = useState(false);

	return (
		<div className="flex min-h-dvh flex-col">
			<Header
				phoneMenuOpen={phoneMenuOpen}
				setPhoneMenuOpen={setPhoneMenuOpen}
			/>
			<div inert={phoneMenuOpen} className="flex grow flex-col">
				<main className="grow p-2 xs:p-4">
					<div className="mx-auto max-w-page border bg-layer1 p-4 md:p-6">
						{children}
					</div>
				</main>
				<Footer />
			</div>
		</div>
	);
}
