# PR 1 — Comparison and plan: KK PestOps + kkpc-field → one product

## Where things stand (please read first)
Most of the merge has **already been built** in an earlier working session. It currently lives on a branch of the **Blue Sky Vacation** repository, as one large change. You have not reviewed it, and it is not on GitHub: every push from that session was refused (403).

This plan proposes redoing it the way your rules require:
- in its own **private** KK Pest Control repository, `kkpestsystem`
- `main` starts as PestOps before the merge
- the existing work is split into the 8 small PRs you listed, each reviewed and merged by you

Nothing reaches `main` or goes live without your merge.

## What each system has

| Area | A — KK PestOps (base) | B — kkpc-field |
|---|---|---|
| Who it's for | Office: one web app | Technician phone app + admin dashboard |
| Data storage | This device only (browser), optional cloud sync | Supabase cloud only |
| Customers, contracts, bait stations, chemicals and stock | ✅ Full | ❌ (job has a client name and address only) |
| Quotations (company letterhead format), invoices | ✅ Full | ❌ (job price only) |
| Schedule, contract visits planned automatically | ✅ | ❌ (admin creates each job) |
| Service report | ✅ Digital: pest levels, stations, chemicals, signature | Photos of the paper report, with a blur check |
| Technician login and phone app | ❌ | ✅ Username + PIN, English/BM, "Remember me" |
| Commission (RM2 / RM5 / RM2 per building, rate copied onto each job) | ❌ | ✅ |
| Customer review bonus (RM2, office approves) | ❌ | ✅ |
| Payment collected on site + proof photo, office verifies | ❌ | ✅ |
| Finish-job celebration with earnings | ❌ | ✅ |
| Face clock-in (consent, liveness, selfie + GPS, server check) | ❌ | ✅ |
| Live technician map, today's route replay | ❌ | ✅ Life360 style |
| Accounts: first account = admin, add technician, remove/restore access | ❌ | ✅ |
| Database security rules (row-level security) | n/a | ✅ every table |
| Look | Green / black / gold, your logo | Navy / orange |

## Overlaps and conflicts, and how I propose to resolve them

1. **Two admin screens.** B's admin page is folded into A's office app as new pages: Live Map, Attendance, Commission, and Technicians & Rates. *Proposal: one office app.*
2. **Two job models.** B's job only knows a client name and address. A's job belongs to a customer, contract and stations.
   - *Proposal:* keep A's model and add B's fields to it: commission rate, payment, review, checklist.
   - The technician app reads the customer name and address copied onto the job.
3. **Two reports.** *Proposal:* the digital report is the main one; the paper-report photo becomes optional (you asked for this). Both are kept.
4. **Job statuses.** A uses Scheduled / In progress / Completed / Cancelled; B uses assigned / in_progress / done. *Proposal:* map them one-to-one. Only the office can cancel or reopen a job.
5. **Where office records live in the cloud.** Customers, quotes, invoices and so on are A's records; B has no equivalent.
   - Option (a): one general "records" table. Already built and tested, simple. Harder to browse in the Supabase dashboard.
   - Option (b): a proper table each. Easier to read and report on later, more work now.
   - **Decision needed.** I recommend (b) if you expect to look at the data in Supabase yourself; otherwise (a).
6. **Device-only mode.** A works without the cloud; B doesn't. *Proposal:* keep device-only mode only for the demo, and use the cloud in real use. **Decision needed.**
7. **Branding.** Use A's green, black and gold with your logo files in both apps. B's navy/orange goes.

## Changes to how A behaves — need your yes/no
- **A1.** Technicians must get the **customer's signature** before they can finish a job (on by default, switchable).
- **A2.** When a technician finishes a job, the office **deducts the chemicals they recorded from stock automatically**.
- **A3.** "Verify payment" on a job **creates the invoice if there isn't one and marks it paid** when the amount covers it.
- **A4.** Customers get a **map location**, set by searching or pasting a Google Maps link. This lets the live map show "at customer".
- **A5.** The **review bonus amount** becomes editable on the Rates page. In B it's a setting in a file; it's still copied onto each job.

## Gaps found while reviewing (not yet fixed, already in B)
1. **Photo privacy (serious).** Any logged-in account can open every photo: site photos, payment slips, review screenshots and **face selfies**. That includes a stranger who signs up and is never approved. *Fix in PR 2:* technicians see only photos for their own jobs and their own selfies; the office sees everything.
2. **Staff list exposed.** Any logged-in account, approved or not, can read every staff name and phone number. *Fix in PR 2:* only approved accounts can.
3. **Open sign-ups.** "Add technician" creates accounts from the browser, so public sign-up must stay switched on. Strangers end up locked out, but they still create accounts.
   - Option: move account creation to a small Supabase function, which keeps the powerful key inside Supabase and never in the repo, and switch public sign-up off.
   - **Decision needed.** I recommend the function.
4. **Face data (PDPA).** Selfies are kept forever, and removing someone's access keeps their face data. *Proposal:* delete face data automatically when access is removed, and delete clock-in selfies after 90 days. **Decision needed on the 90 days.**
5. **Storage limit (1 GB free).** Photos are compressed to about 0.3 MB each. At roughly 8 photos per job plus 2 selfies per technician per day, that's about 300–400 jobs per GB. *Proposal:* show storage use in Settings, and allow older job photos to be archived or deleted. Moving to Supabase Pro (25 GB, about USD 25/month) may be needed later.
6. **Technicians' own earnings.** The app only shows "Earned today". *Proposal:* add "This month" to the technician app.
7. **Testing the security rules.** So far they've been checked by hand. *PR 2* adds a repeatable test script.

## Proposed PRs (each small, reviewed by you before merging)
1. This comparison and plan.
2. Combined `schema.sql`, the photo and staff-list privacy fixes, and the security-rule test script.
3. Accounts and sign-in: owner setup, Add technician, remove/restore access, Remember me.
4. Commission, rates and review-bonus settings, earnings page, finish screen.
5. Face clock-in and the Attendance page.
6. Paper-report photo, payment proof and review uploads, with office verify/approve.
7. Bahasa Malaysia in the technician app.
8. Cloudflare Pages hosting: `_headers` (HTTPS, security headers, camera and location for this site only) and `DEPLOY.md`.

The location search and live map are covered across PRs 3–5. Before PR 8, I'll do a final review covering security, PDPA, mobile camera/GPS and storage.

## What I need from you
1. **Repository:** `kkpestsystem` is created. Give Claude access to it (GitHub → Settings → Applications → Claude → Configure → add kkpestsystem).
2. **Domain:** kkpestctrl.com is the public customer website and stays as it is. The system goes on a subdomain, proposed **staff.kkpestctrl.com**: the office at `staff.kkpestctrl.com/` and the technician app at `staff.kkpestctrl.com/tech.html`. Please confirm the name, and tell me where kkpestctrl.com's DNS is managed, so the new record is added without touching the website or email.
3. **Decisions:** points 5 and 6 under conflicts, A1–A5, and gaps 3 and 4.
