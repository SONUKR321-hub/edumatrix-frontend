# EduMatrix

A register for Indian coaching institutes with owner, receptionist and assigned-teacher workspaces. The React, TypeScript and Vite interface talks to a Node API. Its default local database is a persistent PostgreSQL instance running in the Node process through PGlite. The hosted configuration uses PostgreSQL and Supabase Auth.

## Run a local demonstration

Use Node 24 LTS and npm from the repository root.

```sh
npm ci
npm run migrate
npm run dev
```

Open the local URL printed by Vite, then choose **Open fictional demo**. This action creates a separate Gulmohar Academy with fictional students, charges and payments. Each click from the signed-out welcome screen creates a fresh institute. **Create an institute** creates an empty owner account instead. Save the displayed local recovery key privately. The schema initializes automatically at server startup. No hosted account or environment variable is required locally.

For a built demo with only compiled assets exposed:

```sh
npm run build
npm start
```

Open http://127.0.0.1:4173. Stop the development server before switching between commands against the same local database. Run one Node process for embedded PostgreSQL. Records persist in `.data/postgres`, outside source control. A static-only upload of `dist` cannot serve the API.

## Demonstrate the workflow

1. In an empty institute, create a batch, select its weekdays and class time, then enrol a student. Use Batches → Edit to assign a teacher.
2. In Fees, add a monthly charge for that student's batch. Record part of the charge by cash, UPI or bank transfer. Print the receipt and reload. The remaining balance stays in the ledger.
3. Use **Dues** for charges by fee month. Use **Collections** for money received by payment month. A November payment can clear an October charge. Clear the month filter to include all periods. Each payment settles exactly one charge. An owner can reverse a receipt with a reason and record its replacement. Reversed receipts remain in history.
4. Open a scheduled class from Today or choose its batch and date under Attendance. Mark students and save. The first save captures the roster, including its unmarked students. A correction changes only the marks submitted.
5. Under Settings, add staff and manage access. Local staff accounts use the assigned password and a separately displayed recovery key. In hosted mode reserve their email, then have them register and confirm it. Each account belongs to one institute. Archiving a student preserves their profile, historical receipts and session records.

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:ui
```

The API suite starts an isolated in-memory PostgreSQL database. The browser suite starts the built server on port 4186 against a separate temporary database. Set CHROMIUM_PATH to a compatible Chromium executable if using an existing browser installation. Browser tests cover desktop reporting, receipt print layout and PDF generation, rejected overpayments, mobile attendance and payments, responsive layouts, keyboard focus and an automated contrast/accessibility check on Today.

## Hosted configuration

Copy `.env.example` to `.env`. Keep this private. Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY with the Supabase project's public Auth settings. Set DATABASE_URL on the server to a PostgreSQL connection URL that can create and access the private edumatrix schema. Use the project's TLS-enabled connection settings. Keep edumatrix outside Supabase's exposed Data API schemas. Supabase email confirmation must be enabled, with the application origin in the allowed redirect URLs. Configure email delivery and recovery redirects. Set COOKIE_SECURE=1 behind HTTPS. HOST and PORT configure the Node listener. Rebuild after changing either VITE_ setting.

The server verifies the Supabase identity against the provider before resolving the membership. Authorization is enforced by the API; the browser has no database credentials. Composite foreign keys reject cross-institute relationships. A transaction and charge-row lock protect payment recording, and each institute has a unique payment request key. The local demo uses a time-limited HttpOnly session cookie and hashed passwords and recovery keys.

Run npm run migrate against the selected database, build, and serve using npm start. Hosting, Supabase email delivery, live account confirmation/recovery, backups and restore on the intended infrastructure require verification before a real-data pilot. The local setup and automated workflows can be demonstrated independently.

## Design references

- Google Classroom's Android Classwork flow starts by choosing a class. EduMatrix opens a dated roster directly from each class on Today. https://support.google.com/edu/classroom/answer/6020293?co=GENIE.Platform%3DAndroid
- Stripe's partial-payment documentation distinguishes an invoice from the several payments that settle it. The EduMatrix ledger shows a fee month, remaining amount and payment history separately. https://docs.stripe.com/invoicing/partial-payments
- Linear's My Issues groups personal work, and its November 2026 mobile release brings detailed review into the phone workflow. EduMatrix scopes teacher agendas to their assignments and lets teachers complete attendance on a narrow screen. https://linear.app/docs/my-issues and https://linear.app/changelog/2026-11-04-mobile-diffs

The original prototype stored sign-in, students, fees and timetable in React state seeded from src/data/mockData.ts. The register replaces that entry point. The original view components remain available in the repository.
