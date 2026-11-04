# Keep every Member indefinitely

The shop's ethos is "once a member, always a member", so every Member migrates with their rental history and balance, however long ago they last rented, and the new system never lapses or deletes a Member for being inactive. The shop's privacy notice explains why the data is kept. Plaintext passwords and the legacy marketing flags are never migrated, and the legacy backups are destroyed within six months of go-live.

## Considered Options

- **An inactivity cut-off**, deleting or anonymising Members after N years without a rental or payment. Two years (~880 Members on the October 2026 backup) was the research's suggestion. Six years (~1,750) matched the Limitation Act and HMRC periods. Rejected by the shop: lapsing a Member contradicts how it treats its customers.
- **A minimal dormant record**, keeping name and Member number but dropping contact details and history after N years. Rejected for the same reason.

## Consequences

- UK GDPR's storage limitation principle still applies. "No longer than necessary" needs a documented reason, so the shop should:
  - write down its legitimate interest in a short legitimate interests assessment
  - name that interest and the indefinite retention in the privacy notice
  - honour objections and erasure requests.
- No erase or export feature is built. In 26 years the shop has never had a request. If one arrives, it is handled by hand within the one-month legal deadline. Staff answer a request for a copy from the Member's page, which shows everything the database holds about them. A developer erases a Member once nothing is Out and their Balance is zero, deleting their details, notes, Rentals and Balance entries: the All-time rental counts already hold their Rentals, and past Takings lose their payments. Revisit this once Members can log in.
- Debts older than six years migrate as part of the balance, even though they can no longer be enforced.
- Free-text notes about Members are the riskiest data kept indefinitely. They stay disclosable in a subject access request.
- See the local research note on UK GDPR member data retention for the underlying rules.
