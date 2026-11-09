# A Title's running time is its own, starting from its Blu-ray's

The old system recorded a running time only on each Release, and the times really do differ by Format. A UK DVD or VHS is PAL, played at 25 frames a second rather than film's 24, so it runs about 4% short, while a Blu-ray runs at the film's own speed. Of the 1,238 Titles at cutover with a timed DVD and Blu-ray, 641 differ by exactly that, 381 are the same and 216 differ otherwise. In a sample, TMDB's running time matched the Blu-ray's in 39 of 40 of those PAL pairs, and the DVD's alone in none. Staff want one running time per Title, so a Title has its own, which Staff set on the Title form and the TMDB lookup fills in or offers. Each Title the shop had started from its Blu-ray's time, else its DVD's, else the longest of its other Releases'. The shop screens its cinemas from Blu-ray whenever it can, in slots of up to 2 hours, so the Blu-ray's time is the one that matters, and it is on the same footing as TMDB's.

## Considered Options

- **Work it out from the Releases each time.** Rejected: nobody can give a Release a running time in the admin, so Titles added since cutover could never have one, and TMDB's would have nowhere to go.
- **Start from the DVD's, as Staff first asked.** Rejected: 52 Titles would look as though they fit a 2-hour slot, but their Blu-ray runs over.
- **Start from the longest.** Rejected: it takes any wrongly high figure and any longer cut, such as a Shrek DVD recorded at 133 minutes.

## Consequences

- **A Title whose Blu-ray was recorded with its DVD's time starts about 4% short.** Of 25 sampled Titles whose DVD and Blu-ray times are the same, 10 carry the DVD's. Picking the Title's TMDB match offers TMDB's time in its place.
- **The pipeline doesn't fill a Title's running time,** though the legacy data could, which departs from ADR-0006's rule that the pipeline follows the schema: it was to be deleted within the month, and production is never loaded again, so the migration that added it filled production's. A `load` after it leaves the dev target's Titles without running times.
- **Releases' running times are dropped** once that pipeline, which fills them, is deleted.
