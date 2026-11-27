# Free deployment: Vercel Hobby + Turso + Google Drive + Gemini

This guide configures a hobby project deployment. Free-tier quotas and provider terms can change; review each provider's current plan before relying on its limits. Never commit credentials or put them in frontend variables.

## 1. Create Turso database

1. Create a Turso account and a database for `trip-slip-keeper` in a region near users.
2. Create a database auth token with read/write access.
3. Copy the database URL (`libsql://...`) and token into Vercel as `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.
4. The application uses Turso whenever `TURSO_DATABASE_URL` is set; otherwise local SQLite remains the default.

## 2. Configure Google Drive API

1. In Google Cloud Console, create/select a project, enable Google Drive API, and configure the OAuth consent screen.
2. Create an OAuth client and obtain a refresh token through Google's OAuth 2.0 Playground (use your own client credentials) or a local OAuth script. Request only `https://www.googleapis.com/auth/drive.file`.
3. Add `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN`, and an optional `GOOGLE_DRIVE_ROOT_FOLDER_ID` to Vercel. Do not expose these as `NEXT_PUBLIC_*` variables.
4. Set `STORAGE_PROVIDER=google_drive`. Tokens refresh automatically; local cache files may disappear between serverless invocations, so stored Drive IDs are used to retrieve them.

## 3. Configure Gemini

1. Create a Gemini API key in Google AI Studio and review the current Free Tier quotas and data terms.
2. Set `AI_PROVIDER=gemini`, `GEMINI_API_KEY`, and optionally `GEMINI_MODEL=gemini-3.5-flash-lite` in Vercel. Without a key, the deterministic local extractor is used.

## 4. Deploy on Vercel Hobby

1. Import the GitHub repository into a Vercel project on the Hobby plan.
2. Use Node.js `26.x` and add the environment variables from the sections above. Add `APP_URL=https://<your-vercel-domain>`, `COOKIE_SECURE=true`, `DEMO_MODE=false`, and `MAX_UPLOAD_BYTES=4000000`.
3. Optionally set `LOCAL_STORAGE_DIR=/tmp/drive`; this cache is disposable and Drive remains the source of truth.
4. Deploy the project and wait for the build to finish.

## 5. Migrate and verify

Run the migration command from a trusted local terminal with the production Turso variables set:

```sh
npm ci
npm run db:migrate
```

Then open `/api/health`. A successful response includes `ok: true` and `dbDriver: "turso"`. Register a non-demo account, create a trip, upload a small receipt, review the extraction draft, and test receipt preview and export. Keep a local copy of deployment credentials in a password manager; rotate any credential that is accidentally exposed.

## Environment variable checklist

- `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`
- `APP_URL`, `COOKIE_SECURE`, `DEMO_MODE`
- `AI_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL`
- `STORAGE_PROVIDER`, `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN`, `GOOGLE_DRIVE_ROOT_FOLDER_ID`
- `MAX_UPLOAD_BYTES=4000000`, optional `LOCAL_STORAGE_DIR=/tmp/drive`
