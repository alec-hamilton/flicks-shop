import type { AnyFormApi } from "@tanstack/react-form";
import { useState } from "react";
import type { ShownMatch } from "#/admin/components/tmdbLookup";
import { Alert, AlertDescription } from "#/admin/components/ui/alert";
import { Button } from "#/admin/components/ui/button";
import { PictureFrame } from "#/admin/components/ui/picture-frame";
import { useStaffFn } from "#/admin/components/useStaffFn";
import type { TmdbMatch } from "#/admin/lib/titleDetails";
import {
	type Picked,
	type PickedFields,
	pickTmdbCandidate,
	tmdbPosterUrl,
} from "#/admin/lib/tmdbMatch";
import { tmdbPickDetails } from "#/admin/server/staff/titles";
import type { TmdbCandidate } from "#/admin/server/staff/tmdbLookup.server";

/** The fields picking a TMDB candidate fills in. */
const pickedFields = [
	"name",
	"yearMade",
	"certificationCode",
	"review",
	"mainLanguageCode",
	"countryCodes",
	"runningTimeMinutes",
] as const satisfies (keyof PickedFields)[];

const noOffers: Picked["offers"] = {
	certification: null,
	review: null,
	mainLanguage: null,
	runningTime: null,
};

/** The field each of TMDB's offers goes in, when Staff take it. */
const offerFields = {
	certification: "certificationCode",
	review: "review",
	mainLanguage: "mainLanguageCode",
	runningTime: "runningTimeMinutes",
} as const satisfies Record<keyof Picked["offers"], keyof PickedFields>;

/**
 * The Title form's TMDB match: the one it shows, starting with the Title's own, `tmdbMatch`, with
 * its poster at `posterPath`, and what TMDB has in place of what Staff kept, for them to take
 * instead. Picking a candidate fills in `form` from it (`pickTmdbCandidate`), with its UK
 * certificate, Countries and running time if TMDB answers. Removing the match takes it and its
 * offers away.
 */
export function useTmdbMatch(
	form: AnyFormApi,
	tmdbMatch: TmdbMatch | null,
	posterPath: string | null,
) {
	const [shown, setShown] = useState<ShownMatch | null>(
		tmdbMatch ? { tmdbMatch, name: null, year: null, posterPath } : null,
	);
	const [offers, setOffers] = useState<Picked["offers"]>(noOffers);
	const pickDetails = useStaffFn(tmdbPickDetails);
	return {
		shown,
		offers,

		async pick(candidate: TmdbCandidate) {
			// Picked without them if TMDB doesn't answer: the rest is in hand.
			const details = await pickDetails({
				data: { tmdbMatch: candidate.tmdbMatch },
			}).catch(() => undefined);
			const picked = pickTmdbCandidate(
				Object.fromEntries(
					pickedFields.map((name) => [name, form.getFieldValue(name)]),
				) as PickedFields,
				candidate,
				details?.answered
					? details
					: { certification: null, countries: [], runningTimeMinutes: null },
			);
			form.setFieldValue("tmdbMatch", picked.tmdbMatch);
			for (const name of pickedFields) {
				form.setFieldValue(name, picked[name]);
			}
			setOffers(picked.offers);
			setShown(candidate);
		},

		remove() {
			form.setFieldValue("tmdbMatch", null);
			setOffers(noOffers);
			setShown(null);
		},

		/** Puts what TMDB offers in place of what Staff kept in its field, and stops offering it. */
		take(offer: keyof Picked["offers"]) {
			const offered = offers[offer];
			if (offered) {
				form.setFieldValue(
					offerFields[offer],
					typeof offered === "object" ? offered.code : String(offered),
				);
			}
			setOffers({ ...offers, [offer]: null });
		},
	};
}

/** The TMDB match's poster, large and framed, or an empty frame in its place where there's none. */
export function Poster({ path }: { path: string | null }) {
	return (
		<PictureFrame className="w-full max-w-[220px]">
			{path ? (
				<img
					src={tmdbPosterUrl(path, 342)}
					alt=""
					width={185}
					height={278}
					className="block aspect-[2/3] h-auto w-full object-cover"
				/>
			) : (
				<span className="flex aspect-[2/3] w-full items-center justify-center">
					Poster from TMDB
				</span>
			)}
		</PictureFrame>
	);
}

/** What TMDB has in place of what Staff kept on the form, for them to take instead. */
export function TmdbOffer({
	offer,
	use,
	onUse,
}: {
	offer: string;
	/** What the button that takes it says. */
	use: string;
	onUse: () => void;
}) {
	return (
		<Alert role="status">
			<AlertDescription className="gap-2">
				<p className="whitespace-pre-line">{offer}</p>
				<Button type="button" variant="outline" size="sm" onClick={onUse}>
					{use}
				</Button>
			</AlertDescription>
		</Alert>
	);
}
