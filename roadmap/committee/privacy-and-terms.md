# Privacy notice and terms: what the committee approved

**Approved by the committee, unanimously, on 16 December 2026**, with the
safeguarding form's DPIA and the timeline as proposed: registrars use the
app from 7 January 2027, and members are invited to sign in over the weeks
after that, by the superuser. Published on 17 December 2026, without the
draft line. Every Emergency contacts flag given before the meeting was taken
away the same day, so the chair approves each holder afresh (decision 12).

Drafts at `/privacy` and `/terms`, first written on 21 November 2026 against
the system as built and the round 1 and Phase 6 privacy reviews
(`roadmap/reviews/round-1-privacy.md`), and revised on 4 December 2026 for
everything built since: accounts, safeguarding forms and emergency contacts
(Phase 8), card top-ups (Phase 4), logins of their own (Phase 12),
membership by season (Phase 13), guests' contacts (Phase 14) and coaches
(Phase 15). Both end with "Draft for the club committee's approval". That
line comes off once they're agreed.

Each decision below is written into the drafts as a proposal. Agreeing the
drafts means agreeing these, so each one is worth a sentence in the minutes.
Decisions 1 to 9 were in the first drafts; 10 onwards are new.

**The terms say what a member agrees to, not how the app works.** They name
no prices, amounts, screens, roles or suppliers, so the app can change
without a new revision. The privacy notice is different: the law asks it to
say what's held, who sees it, who handles it and for how long, so it has to
change whenever those do. Updating it needs no one's acceptance, only that it
stays true.

The safeguarding form's DPIA (`dpia-safeguarding-form.md`) is approved
alongside these, since decisions 10 to 13 are what it assesses.

## Decisions the drafts propose

| # | Decision | What the draft says | Why |
|---|---|---|---|
| 1 | Lawful basis | Membership: necessary for the membership. Attendance, including guests and coaches: legitimate interests (knowing who was in our care, charging correctly). Financial records: the club's duty to keep financial records. Safeguarding forms and emergency contacts: legitimate interests in keeping people safe. Medical and support information: explicit consent (decision 10). Nothing else relies on consent. | Round 1, C3. Consent would be withdrawable, which doesn't work for a ledger or an attendance record. |
| 2 | Retention, members and accounts | Two years after membership lapses, or after they last trained if that's later, then name, date of birth, gender, Athletics NI number, email and emergency contact are removed. | Round 1, C4. Long enough for someone who misses a season to rejoin without re-entering everything. |
| 3 | Retention, training credit | Six years, as financial records, kept without personal details once those are removed. | Six years is the usual period for accounting records. The ledger can't be deleted, only made anonymous. |
| 4 | Retention, guests | **Changed.** A year after their last session, their name and contact are deleted. Their attendance and what they paid are kept without them. | The first draft deleted their attendance too, which would have made old nights' takings stop adding up. Built (migrations `0044`, `0045`), and run by the Klubfunder sync. |
| 5 | Retention, paper sheets and downloaded reports | Destroyed once recorded or no longer needed. | Round 1, C8, and P7. No fixed period, because it's a volunteer's judgement. |
| 6 | Response time for requests | One month. | The legal maximum for a subject access request. |
| 7 | Credit handed back | **Changed.** Credit paid in is the account's, and is returned on request or when leaving, without saying how (cash today). The club can move credit between accounts on request. | The first draft said cash only, a registrar or an administrator, and only an administrator moves it. Those are how the app works today, and may change, for example to refund a card payment to the card. |
| 8 | Volunteers' obligations | A section of the terms for anybody trusted with other people's information: use it only for the club, keep devices locked with a passcode, secure and destroy anything printed or downloaded, report a lost device, and open emergency contacts, medical information or a safeguarding form only when needed. | Round 1, C8, and the Phase 6 pass, P7. It names no role or screen, so new roles and screens are covered as they come. |
| 9 | Contact | `info@omaghharriers.com` for every request. | Already the club's address. Whoever reads it needs to know these requests have a deadline. |
| 10 | Safeguarding forms | The section proposed in Phase 8's privacy review (P8-1): what the form asks, medical and support information only with explicit consent, withdrawn by changing the form or emailing. Replaced each season, deleted once its season's grace period ends if the child isn't re-registered. | Phase 8, P8-1. The old notice said the club holds no medical information. Medical consent wording approved 30 Nov 2026. |
| 11 | The adults' email addresses on the form | Used for contact about a safeguarding matter, where others in the club, such as the safeguarding officers, may be copied in. | P8-2, settled by the vice chair on 1 Dec 2026. |
| 12 | Who can open emergency contacts | A small number of coaches and helpers approved by the chair, each with a reason recorded. The chair approves each addition and removal, so the list can change between meetings; administrators make the change once the chair agrees, and remove access at once for a lost phone, telling the chair. The committee reviews the list each season. They see the whole club's contacts, junior members' medical and support information and first-aid answer, and that day's guests' contacts, on their phone, for up to a year without a refresh. Every opening is recorded. **Agreed 16 Dec 2026.** The 4 logins that held the flag before the meeting lost it on 17 Dec 2026, so the chair approves each holder afresh. | P8-3. Given before the committee signed off, and from go-live it's who can read children's medical details. |
| 13 | Emergency contacts holders' obligations | Folded into decision 8: look at somebody's emergency contacts, medical information or safeguarding form only when needed; pass medical information only to the emergency services or whoever is looking after the child; don't keep it anywhere else; what's opened may be recorded and checked. | Phase 8's terms item: coaches' and officers' obligations, as decision 8 does for registrars. |
| 14 | Retention, the two logs | Records of who opened emergency contacts and who viewed a safeguarding form: six years. | P8-4. Long enough to answer a complaint or a subject access request. They hold no health data but do say whose details somebody looked at. |
| 15 | A "no" to photos | Passed privately to whoever takes photos for the club. Not shown in Emergency contacts. | Settled 1 Dec 2026 (administrators tell the PRO). |
| 16 | Ways to pay | Credit can be added in any way the club offers, cash or card today. **Any fee is shown before paying** (the club pays the card fee today). The terms name no amounts, prices or payment provider; Stripe is named in the privacy notice, where the law asks for it. | So the amounts, the price of a session, the fee and the provider can change without a new revision. |
| 17 | A lapsed account | Access may be limited or stopped when membership lapses or a member leaves. | Today a lapsed account can still sign in and see its statement, but can't take new credit (Phase 13). The terms don't fix that, so it can change. |
| 18 | Logins of their own | More than one person can sign in to an account on request. | Phase 12, as built. Who sees what is in the privacy notice, not the terms. |
| 19 | Bonus credit, discounts and plans | The club may offer bonus credit, discounts or other ways to pay (extra credit for a larger top-up, a monthly plan), each with its own conditions shown when it's offered. **Bonus credit and discounts are used for training but aren't paid back.** | Planned: rewards (add £40, get £50) and paying monthly at a discount. Without this, a parent could ask for £50 back for £40 paid. |
| 20 | Improving the app | Features of the members' area and the club app may be added, changed or withdrawn, and that isn't a change to the terms. Prices and payment methods are the club's to set. What a parent has paid in is always theirs to have back, whatever changes. | So the app can keep improving without a new revision. The promise about paid-in credit is what keeps the flexibility fair to parents. |

## Still open, and not in the drafts

- **Who can see the arrears list** (Phase 6 pass, C9). Every administrator can
  see which accounts are overdrawn. The draft says administrators see
  everything they need to manage accounts, which is true today.
- **Whether to log report downloads** (Phase 6 pass, P7).
- **Whether the safeguarding officers need a screen to read the two logs** (P8-4).
  Today only the site's owner can read them, in the database.
- **A history of consent** (P8-5). The form keeps the latest consent, who gave
  it and when. Earlier saves aren't kept.
- **Records from an incident.** Incident reports are out of scope for now.

## What must be built before the notice is fully true

The drafts describe what the club will do. These need code before they happen
on their own rather than by hand:

- **Deleting log entries after six years** (decision 14). Both logs are
  append-only and refuse DELETE, the service role included, so this needs a
  migration and a step in the Klubfunder sync's housekeeping. Built once the
  committee agrees the period: the oldest entries are from November 2026, so
  nothing is due before November 2032.

Built since the first drafts: removing old guests (round 1, P5, now
anonymised a year after they last came), deleting lapsed seasons'
safeguarding forms, and removing a member's and an account's details two
years after the membership lapses or on request (round 1, P4, 4 December
2026). The two years count from when a member was last involved, so a
lapsed member who still trains is kept, and so is a coach, a volunteer with
access, or anybody who trains free. An account with money on it is kept
until the balance is settled. And the registrar's phone keeps each night's
copy for two days (round 1, P3), plus the last night seen for each squad,
which starting a session with no signal needs, and clears them all when the
login no longer holds Registration.

## Since the first drafts: households are accounts

On 28 November 2026 the site stopped saying **household** and started saying
**account** for who pays. The drafts now say account throughout, and decision
1 says "financial records" rather than "accounts", so it reads one way.

## After approval

- Remove the draft line from both pages.
- Publish both, and tell account holders (both pages promise that).
- Ask everyone to accept the new terms. The members' area records only that
  a login accepted, not which version. Before go-live only a few committee
  members have used it, so for this revision clearing `terms_accepted_at` on
  every login is enough. A terms version is worth adding before the
  revision after.
