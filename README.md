# Finorama

[Open Finorama on GitHub Pages](https://imsuryasen.github.io/Finorama/)

Finorama is a personal finance workspace for people who want to keep a transaction journal, a net-worth snapshot and the documents behind their expenses in one place. It uses INR and starts empty: a missing balance is shown as **Not set**, not mistaken for zero.

## The problem and intended impact

A bank statement records a payment, a receipt explains it, and a spreadsheet may hold the bigger picture. When those records live in different places it is hard to answer simple questions: *What did I spend? How much did I save? Where is that receipt?*

Finorama brings these records into one private workspace. Its intended impact is less time rebuilding a financial picture from scattered files, clearer income and expense totals, and records that remain available after closing the browser. It is a recordkeeping tool, not a bank connection or a source of financial advice.

## What works today

| Area | Available |
| --- | --- |
| Transactions | Add, search, filter and delete income and expense entries. Amounts are stored as integer paise. Duplicate detection is scoped to the workspace. |
| Dashboard | Income, spending, savings rate, recent activity and manually configured net worth. |
| Settings | Save accounts, categories, tags, assets, liabilities and the preferred overview period. The current dashboard totals are all-time. |
| Documents | Upload, list, download and delete private files (up to 20 MiB per file). Uploading a statement does not turn it into transactions. |
| Hosted accounts | Choose **Sign in with GitHub** to create or reopen your Supabase workspace. Each account sees only its own records and files. Finorama never asks for your GitHub password or access to repositories. |

## Technology and data flow

| Layer | Hosted version | Local single-owner version |
| --- | --- | --- |
| Interface | React, TypeScript, Vite, CSS, Lucide icons | Same interface |
| Hosting | GitHub Pages, serving the built `docs/` directory | Wrangler on `127.0.0.1:8787` |
| Identity | GitHub OAuth via Supabase Auth (PKCE) | Owner-password session cookie |
| Database | PostgreSQL with row-level security (RLS) | Cloudflare D1 emulation backed by SQLite |
| Documents | Private Supabase Storage bucket, with user-scoped paths | Local R2 storage |

**GitHub serves only the application files.** It does not store form submissions or uploaded documents. The hosted app uses a public *publishable key* and the signed-in user's session. PostgreSQL policies enforce row ownership, and Storage policies enforce file ownership. A confirmation in Settings deletes the current workspace's records and files, not other users' data or the sign-in account.

The local database and the hosted database are separate. Publishing, updating or cloning this repository does **not** upload anyone's existing local records.

## Run locally

Use Node.js 22.19 or later:

```sh
npm ci
npm start
```

Open <http://localhost:8787>. On first start, Finorama generates a private `.dev.vars` file containing the local `OWNER_PASSWORD` and `SESSION_SECRET` unless one already exists. Read the owner password on your own machine; do not share or commit that file. Existing local owners can keep their previous password by setting `OWNER_PASSWORD` there.

The launcher applies pending migrations and reuses `.wrangler/state`. Close and reopen with `npm start` in the same folder. To back up local records, stop the server and copy that directory to private storage. Deleting it deletes the local database and file copies. The legacy `ledgerly-db` binding name is intentional: changing it could disconnect an existing installation from its data.

## Deploy to GitHub Pages

1. Create a **new Supabase project** in an organization you control. Open its SQL Editor and run [the Finorama migration](./supabase/migrations/20261213000100_finorama.sql) once. It creates the transactions and preferences tables, private document bucket, grants and ownership policies together. Do not make the bucket public or disable RLS.
2. Set the Supabase **Authentication → URL Configuration → Site URL** and allowed redirect URL to `https://imsuryasen.github.io/Finorama/` (change it for a fork). In GitHub Developer Settings, register an OAuth app with that homepage and the **exact callback URL** from Supabase's GitHub provider settings, `https://<project-ref>.supabase.co/auth/v1/callback`. Disable wildcard redirects and leave device flow off. In Supabase **Authentication → Sign In / Providers → GitHub**, enable the provider and save the GitHub OAuth client ID and secret there only. Keep new signups enabled. GitHub sign-in needs no SMTP sender.
3. Set `VITE_SUPABASE_URL` (the project's `https://…supabase.co` URL) and `VITE_SUPABASE_PUBLISHABLE_KEY` (begins with `sb_publishable_`) in your ignored `.env.pages.local`. These two values are designed for browsers. **Never** put a database password, personal access token, service-role key or `sb_secret_` key in a `VITE_` variable or in this repository.
4. Run `npm test` and `npm run build:pages -- --outDir docs`. Commit the generated `docs/` and push to `main`. In **Settings → Pages**, choose **Deploy from a branch → main → /docs**. Rebuild and push when the frontend or either public variable changes. Without both variables the build shows a setup screen rather than accepting data.
5. Verify with two GitHub accounts: save an entry and document as A, sign out, and verify B has an empty workspace. Sign back in as A in another browser to confirm persistence. Closing the tab may end the browser session; it does not delete anything from the database.

To preview the hosted build locally, set the two public variables in an ignored `.env.pages.local`, run `npm run build:pages`, then `npx vite preview`. Do not point test runs at a workspace containing real financial data.

## Validation and project structure

```sh
npm test             # local save/reopen, validation and duplicate regression tests
npm run build        # type-check and build the local app
npm run build:pages  # type-check and build with project-relative asset paths
```

- [`src/`](./src): shared finance UI, hosted account screens and database client.
- [`supabase/migrations/`](./supabase/migrations): hosted database and private file policies.
- [`worker/`](./worker) and [`migrations/`](./migrations): local single-owner API, tests and SQLite schema.
- [`docs/`](./docs): the generated static frontend served by Pages. No database or local files are included.

## Future enhancements

- Implement persistent budgets, savings goals, subscriptions, recurring payments and categorization rules. These navigation sections are **placeholders** today.
- Connect date filters to dashboard totals; add real cash-flow and category charts.
- Add CSV column mapping and duplicate preview, then opt-in OCR with review before saving.
- Add account recovery UI, MFA, accessibility coverage, and user-controlled exports and recovery testing before wider use.
- Add optional Google Drive imports with explicit folder consent. There is no active Drive integration or background import today.

For real financial records, operate a trusted frontend origin, configure provider quotas and backups, and review the deployment's authentication and data-retention settings. This project has not undergone an independent security audit.
