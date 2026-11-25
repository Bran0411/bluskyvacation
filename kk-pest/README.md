# KK Pest Control — Office System + Technician App

One system, two apps, one shared database:

| App | Who | Open |
|---|---|---|
| **Office system** (`index.html`) | You and office staff, on a computer | https://staff.kkpestctrl.com/ |
| **Technician app** (`tech.html`) | Technicians, on their phones | https://staff.kkpestctrl.com/tech.html |

**Office system:** dashboard, schedule, customers and bait stations, contracts with auto-scheduled visits, quotations, invoices, chemical stock, reports (including the pest activity trend report), **live technician map**, **attendance and face clock-in approvals**, **commission and payment checks**, technician accounts and commission rates.

**Technician app** (English / Bahasa Melayu):
- Face clock-in, then today's jobs with navigation.
- Job checklist, plus the **digital service report**: pest activity, station checks, chemicals used, findings and the customer's signature.
- Site photos, customer payment with proof, review bonus.
- Finish screen with their earnings.

How a job flows: the office creates the job, or it's scheduled automatically from a contract → the technician sees it on their phone → clocks in, does the work and fills in the report → the office sees it **live**. Chemical stock is deducted automatically. The office verifies the payment, which marks the invoice as paid, and prints the branded service report for the customer.

## One-time setup (about 20 minutes)

1. **Supabase:** create a free project at supabase.com. Pick the Singapore region; it's closest to Sabah.
2. **Database:** open SQL Editor, paste all of `schema.sql`, and click Run.
   - It's safe to run again.
   - If you already set up the earlier KK Pest Control Field app, running it upgrades that database and keeps its data.
3. **Email confirmation:** go to Authentication → Providers → Email and turn off **Confirm email**.
4. **Config:** go to Project Settings → API. Copy the **Project URL** and the **anon public** key into `config.js`.
5. **Put it online at staff.kkpestctrl.com** (free, with GitHub Pages):
   1. On GitHub, create a new repository named `kkpestctrl-app`.
   2. **Add file → Upload files**, and drag in *everything inside* this folder, including the `CNAME` file. Then commit.
   3. Go to **Settings → Pages**. Under Source, choose **Deploy from a branch**, then **main** / **(root)**, and Save.
   4. At your domain registrar, add a DNS record: type **CNAME**, name **staff**, value **bran0411.github.io**.
   5. Back in Settings → Pages, wait for the domain check to pass, then tick **Enforce HTTPS**. This can take up to an hour. https is required for the camera and GPS.
6. **Owner account:** open https://staff.kkpestctrl.com/ and click **First time? Create the owner account**. The first account created becomes the administrator.
7. **Technicians:** in the office system, go to **Technicians → Add technician** and enter their name, username and PIN (6+ digits). Give them the technician app link with their username and PIN. On their phone: Share → **Add to Home Screen**.

Until step 4 is done, the office system runs on one device only (data saved in the browser), as it did before.

## Things to know
- **Commission:** each job type has a technician commission (Standard RM2, Fogging RM5, Pulapol RM2 per building). Edit the rates in **Technicians & Rates**.
  - A job takes its commission from the type chosen when it's created; rate changes only affect new jobs.
  - The review bonus (`REVIEW_BONUS` in `config.js`) counts once you approve the customer's review screenshot.
- **Technicians cannot** change prices, customers, dates or commission, approve their own face or attendance, see customer records, or cancel jobs. The database enforces all of this.
- **Finish rules** are set in `config.js`. By default a technician can finish a job only when:
  - every checklist item is done and every station is checked
  - the customer has signed and there's at least 1 site photo
  - the payment is saved (or marked "Invoice later")

  The paper report photo is optional, because the digital report replaces it.
- **Face clock-in** stores biometric data, which Malaysia's PDPA treats as sensitive. Technicians give consent in the app. Delete their face data when they leave (Attendance → Delete face data).
  - Matching runs on the phone and the database forces doubtful clock-ins to "pending" for your approval. Treat it as a strong deterrent with an audit trail, not bank-grade identity checking.
- **Location** is shared only while a technician is clocked in and the app is open.
  - The **Live Map** shows who is on duty, driving or at a customer, plus today's jobs. Tap a technician to see where they are, their jobs and commission today, replay today's route with the time slider, or get directions to them.
  - For "At customer" to work, give customers a map location: on the customer page, tap **Find on map**.
  - Old links to `admin.html` open the live map.
- **Backups:** Supabase keeps your data in the cloud. Use Settings → Export backup monthly for your own copy.
- **Logo:** to change it, replace `logo-512.png`, `logo-192.png`, `logo-sm.png` and `logo-mark.png`, keeping the same names and sizes.
