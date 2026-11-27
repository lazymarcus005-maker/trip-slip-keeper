# Trip Slip Keeper

Mobile-first trip expense sharing with SQLite, role-based access, receipt review, summaries, settlement suggestions, and CSV/JSON exports.

## Run locally

Requirements: Node.js 26.8.1+ and npm.

```sh
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

Open <http://localhost:3000>. The app creates `data/trip-slip-keeper.sqlite` automatically and stores receipt/export files under `storage/drive/`. Set `DEMO_MODE=false` to hide the demo callout.

Demo users: `alice@demo.local`, `bob@demo.local`, `chloe@demo.local`; password for each: `DemoPass123!`. Alice is trip owner, Bob editor, Chloe viewer. Invite code: `CM2026DEMO`.

## Environment

Copy `.env.example` to `.env.local` for overrides. Defaults use local SQLite, offline deterministic receipt hints, and local Drive mirror. Optional integrations:

- `AI_PROVIDER=local|openai|gemini`; set `OPENAI_API_KEY` / `OPENAI_MODEL` or `GEMINI_API_KEY` / `GEMINI_MODEL` for vision extraction. AI results remain drafts and require human review.
- `STORAGE_PROVIDER=local|google_drive`; Google Drive supports `GOOGLE_DRIVE_ACCESS_TOKEN` or OAuth refresh credentials (`GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN`) and optional `GOOGLE_DRIVE_ROOT_FOLDER_ID`.
- Core settings: `APP_URL`, `DATABASE_PATH`, `LOCAL_STORAGE_DIR`, `MAX_UPLOAD_BYTES`, `COOKIE_SECURE`, `SESSION_TTL_DAYS`, `SCRYPT_N`, `DEMO_MODE`.

## Scripts

- `npm run dev` — development server
- `npm run build` — production build
- `npm run start` — production server
- `npm run typecheck` — strict TypeScript check
- `npm run db:migrate` — apply SQLite migrations
- `npm run db:seed` — idempotently add demo data
- `npm run test` — unit and integration tests
