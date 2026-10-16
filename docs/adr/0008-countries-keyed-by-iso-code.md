# Countries are keyed by their ISO code

The old system gave each Country its own two-letter code. These aren't ISO codes, and many clash with them: its `CY` is Wales where ISO's is Cyprus, and likewise `IR`, `GE`, `AL`, `SA` and `CH`. Staff only ever see a Country's name, and the Title form fills a Title's Countries from TMDB's codes. So a Country is keyed by its ISO code. For a country TMDB knows, that is TMDB's code: the ISO 3166-1 alpha-2 code, or TMDB's own for a former or unlisted country (`YU` Yugoslavia, `XI` Northern Ireland). For one TMDB doesn't know, it is the ISO 3166-2 code (`GB-WLS` Wales, `GB-SCT` Scotland, `CN-XZ` Tibet, `RU-CE` Chechnya). The old codes survive only inside `transform`, which uses them to translate the legacy Title–Country links.

## Considered Options

- **Keep the old codes as the key, with the ISO code beside them**, as first built. Rejected: every Country would carry two codes. Countries the shop gains from TMDB would also need an old-style code, and 26 of their ISO codes are already other Countries' old codes.
- **Wales and Scotland also carry `GB`.** Rejected: TMDB says `GB` for Welsh and Scottish films, so `GB` would name several Countries and couldn't fill in Britain. Only Britain has `GB`, and Staff pick Wales or Scotland by hand.
- **Made-up two-letter codes for the countries TMDB doesn't know.** Rejected: TMDB takes its own codes from the same user-assigned X range (`XC`, `XG`, `XI`, `XK`), so a made-up code could later clash with one. An ISO 3166-2 code can't clash with a two-letter code.
- **Strict ISO 3166-1, without TMDB's own codes.** Rejected: matching TMDB is the code's only job.

## Consequences

- **The Country list is written in the pipeline's code, not fetched.** It holds every country TMDB lists, plus the four TMDB doesn't know. Each entry has its name and, for the shop's own Countries, the old code it replaces. `transform` never calls TMDB. Staff can't add a Country, so a country TMDB adds after go-live reaches the database only by hand.
- **Names:** the shop's own Countries keep their names, in title case as the website had them ("Britain", "America", "Burma"). The rest take TMDB's English names.
- **An old code the list doesn't know fails `transform`.** That stops a Country added to the old system before cutover from silently costing Titles their Countries.
- **Website salvage no longer touches Countries.** It still fills in the Languages' ISO codes. Languages keep the shop's own codes, as ISO 639-1 doesn't tell Mandarin and Cantonese apart.
