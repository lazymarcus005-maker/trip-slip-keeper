# Trip Slip Keeper — Technical Design Specification & System Architecture (TDS)

**เอกสารอ้างอิง:** Phase 2 (System Architecture & Technical Specification)  
**สถานะ:** Baseline สำหรับ Software Engineer Agent (Phase 3)  
**ความสอดคล้อง:** ยึดตาม `docs/URS_SRS.md`, `docs/UX_UI_DESIGN.md`, `docs/RESEARCH.md` และมติ Orchestrator Gate 1

---

## 1. High-Level Architecture & Tech Stack

### 1.1 Confirmed Tech Stack (Gate 1 Baseline)
- **Runtime:** Node.js `v26.8.1` (ใช้ built-in `node:sqlite` และ `node:crypto` โดยไม่มี native C++ add-on dependency)
- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript (`strict: true`)
- **Styling & Icons:** Tailwind CSS 4 + CSS custom properties (ตาม Token ใน `UX_UI_DESIGN.md`) + `lucide-react`
- **Validation:** `zod` (ใช้ร่วมกันทั้ง Request validation, Env parsing และ AI Draft output validation)
- **Database:** Built-in `node:sqlite` (`DatabaseSync`) + SQL migrations แบบ versioned (`src/lib/db/migrations/0001_init.sql`)
- **Auth & Crypto:** Opaque DB-backed session (`tsk_session`) + SHA-256 token hash + `node:crypto.scrypt` password hashing
- **External Integrations:** Standard `fetch` สำหรับ OpenAI Vision, Gemini Vision และ Google Drive API v3 (ไม่ต้องพึ่ง SDK หนัก) พร้อม Zero-Config Local Fallbacks ที่ทำงานออฟไลน์ได้ 100%
- **Route Runtime Policy:** ทุก API Route Handler (`src/app/api/**/route.ts`) และ Server Page ที่แตะ DB/FS/Provider **ต้องประกาศ** `export const runtime = 'nodejs';`

### 1.2 Architecture Diagram

```mermaid
flowchart TD
    Client["Mobile / Desktop Browser (Next.js React 19 + Tailwind 4)"]
    Pages["App Router Pages & Layouts (SSR Auth Guard)"]
    API["Next.js Route Handlers (/api/** | runtime='nodejs')"]
    Auth["Auth & CSRF Guard (tsk_session -> SHA-256 lookup)"]
    Services["Domain Services (Trip, Expense, Split/Settlement, Summary, Receipt, Export)"]
    Repos["SQLite Repositories (Prepared Statements + Transactions)"]
    DB[("SQLite via node:sqlite (data/trip-slip-keeper.sqlite)")]
    AI["ReceiptExtractor Interface"]
    AILocal["LocalReceiptExtractor (Offline Deterministic Heuristics)"]
    AIOpenAI["OpenAIReceiptExtractor (fetch -> Responses API)"]
    AIGemini["GeminiReceiptExtractor (fetch -> Gemini API)"]
    Storage["StorageAdapter Interface"]
    StorageLocal["LocalDriveMirror (storage/drive/<tripId>/)"]
    StorageGDrive["GoogleDriveAdapter (fetch -> Drive API v3)"]

    Client --> Pages
    Client --> API
    Pages --> Auth
    API --> Auth
    Auth --> Services
    Services --> Repos
    Repos --> DB
    Services --> AI
    AI --> AILocal
    AI --> AIOpenAI
    AI --> AIGemini
    Services --> Storage
    Storage --> StorageLocal
    Storage --> StorageGDrive
```

### 1.3 Folder & Module Structure

```text
trip-slip-keeper/
├── docs/
│   ├── MASTER_PLAN.md
│   ├── RESEARCH.md
│   ├── UX_UI_DESIGN.md
│   ├── URS_SRS.md
│   └── TDS_ARCHITECTURE.md
├── data/                              # gitignored — runtime SQLite files
├── storage/                           # gitignored — local drive mirror
│   └── drive/
│       └── <tripId>/
│           ├── Receipts/
│           └── Exports/
├── src/
│   ├── app/
│   │   ├── layout.tsx                 # Root layout, Thai/Inter fonts, CSS tokens
│   │   ├── globals.css                # Tailwind 4 @import + :root design tokens
│   │   ├── page.tsx                   # Redirect -> /trips (if auth) or /login
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx         # Screen 0 — Login (+ optional demo callout)
│   │   │   └── register/page.tsx      # Screen 0 — Register
│   │   ├── trips/
│   │   │   ├── page.tsx               # Screen A — Home / Trip List (+ Create/Join modals)
│   │   │   └── [tripId]/
│   │   │       ├── layout.tsx         # Screen B — Trip Dashboard Shell (Header, KPIs, 4 Tabs, Sticky CTA)
│   │   │       ├── page.tsx           # Default tab redirect -> /trips/[tripId]/expenses
│   │   │       ├── expenses/page.tsx  # Screen C — Expenses Tab (Card + Table, Filters, Add/Edit Sheet)
│   │   │       ├── summary/page.tsx   # Screen E — Summary, Settlement, AI Insight & Export
│   │   │       ├── members/page.tsx   # Screen F — Members & Invites
│   │   │       └── receipts/page.tsx  # Screen G — Receipts Gallery/Table & Drive Sync
│   │   └── api/
│   │       ├── health/route.ts
│   │       ├── auth/
│   │       │   ├── register/route.ts
│   │       │   ├── login/route.ts
│   │       │   ├── logout/route.ts
│   │       │   └── me/route.ts
│   │       ├── invites/
│   │       │   ├── preview/route.ts
│   │       │   └── redeem/route.ts
│   │       └── trips/
│   │           ├── route.ts                                  # GET list, POST create
│   │           └── [tripId]/
│   │               ├── route.ts                              # GET detail, PATCH update, DELETE
│   │               ├── expenses/
│   │               │   ├── route.ts                          # GET filtered list, POST create
│   │               │   └── [expenseId]/route.ts              # GET detail, PATCH update, DELETE
│   │               ├── receipts/
│   │               │   ├── route.ts                          # GET list
│   │               │   ├── extract/route.ts                  # POST upload + AI extract
│   │               │   └── [receiptId]/
│   │               │       ├── route.ts                      # GET detail, DELETE
│   │               │       ├── image/route.ts                # GET authenticated image stream
│   │               │       ├── re-extract/route.ts           # POST retry AI extraction
│   │               │       └── retry-sync/route.ts           # POST retry storage sync
│   │               ├── summary/route.ts                      # GET summary + settlement + insight
│   │               ├── exports/
│   │               │   ├── route.ts                          # GET list, POST save to Drive/Mirror
│   │               │   └── download/route.ts                 # GET direct CSV/JSON download
│   │               ├── members/
│   │               │   ├── route.ts                          # GET members (+ invites for owner)
│   │               │   └── [userId]/route.ts                 # PATCH role, DELETE soft-remove
│   │               └── invites/
│   │                   ├── route.ts                          # GET list (owner), POST create (owner)
│   │                   └── [inviteId]/route.ts               # DELETE revoke (owner)
│   ├── components/
│   │   ├── ui/                        # Button, StatusBadge, CategoryBadge, Money, AvatarStack, FilterChip, ConfirmDialog, Toast, Skeleton, Modal/Sheet
│   │   ├── layout/                    # AppHeader, TripHeader, TripTabs, StickyAddCta
│   │   ├── auth/                      # AuthForm, DemoCallout
│   │   ├── trips/                     # TripCard, CreateTripModal, JoinTripModal, EditTripModal
│   │   ├── expenses/                  # ExpenseFilters, ExpenseFilterSheet, ExpenseMobileRow, ExpenseDesktopTable, ExpenseFormSheet (Screen D), SplitEditor, ExpenseDetailDrawer
│   │   ├── summary/                   # InsightBanner, CategoryCards, DailySpendChart, MemberBalanceTable, SettlementCards, ExportMenu
│   │   ├── members/                   # InvitePanel, MemberList
│   │   └── receipts/                  # ReceiptGallery, ReceiptTable, ReceiptDetailDrawer
│   └── lib/
│       ├── config/
│       │   ├── env.ts                 # Zod-validated env loader
│       │   └── constants.ts           # Categories, Currencies + exponents, Upload limits
│       ├── errors/
│       │   └── app-error.ts           # AppError classes + standard HTTP error envelope mapper
│       ├── db/
│       │   ├── connection.ts          # Singleton DatabaseSync (WAL, foreign_keys=ON) + factory for :memory:
│       │   ├── migrate.ts             # Idempotent migration runner (schema_migrations)
│       │   ├── migrations/
│       │   │   └── 0001_init.sql      # Complete initial DDL
│       │   ├── seed.ts                # Demo data seeder (3 users, 2 trips, expenses, receipts)
│       │   └── repositories/
│       │       ├── user.repo.ts
│       │       ├── session.repo.ts
│       │       ├── trip.repo.ts
│       │       ├── member.repo.ts
│       │       ├── invite.repo.ts
│       │       ├── expense.repo.ts
│       │       ├── receipt.repo.ts
│       │       └── export.repo.ts
│       ├── auth/
│       │   ├── password.ts            # scrypt hash/verify + timingSafeEqual
│       │   ├── session.ts             # opaque token gen, SHA-256 hash, cookie read/set/clear
│       │   ├── guard.ts               # requireAuth, requireTripRole, assertSameOrigin
│       │   └── rate-limit.ts          # In-memory sliding-window rate limiter (login, invite)
│       ├── domain/
│       │   ├── money.ts               # Minor-unit formatting/parsing by currency exponent
│       │   ├── split.ts               # Equal split (deterministic remainder) & Custom split validator
│       │   ├── settlement.ts          # Paid/Share/Net + Σ Net=0 invariant + Greedy settlement
│       │   ├── file-validation.ts     # Magic bytes check (JPEG/PNG/WebP), size check, safe UUID filename
│       │   └── csv.ts                 # UTF-8 BOM CSV generator + formula-injection neutralization
│       ├── providers/
│       │   ├── ai/
│       │   │   ├── types.ts           # ReceiptDraft, ReceiptExtractor, InsightGenerator interfaces
│       │   │   ├── local-extractor.ts # Offline deterministic metadata/filename/keyword extractor
│       │   │   ├── openai-extractor.ts# OpenAI Vision via fetch
│       │   │   ├── gemini-extractor.ts# Gemini Vision via fetch
│       │   │   ├── insight.ts         # Deterministic Thai template + optional LLM phrasing
│       │   │   └── index.ts           # Provider factory with safe fallback
│       │   └── storage/
│       │       ├── types.ts           # StorageAdapter, StoredFile interfaces
│       │       ├── local-mirror.ts    # storage/drive/<tripId>/{Receipts,Exports}
│       │       ├── google-drive.ts    # Google Drive API v3 via fetch (OAuth2 refresh token)
│       │       └── index.ts           # Provider factory
│       ├── services/
│       │   ├── auth.service.ts
│       │   ├── trip.service.ts
│       │   ├── invite.service.ts
│       │   ├── expense.service.ts
│       │   ├── receipt.service.ts
│       │   ├── summary.service.ts
│       │   └── export.service.ts
│       └── validation/
│           └── schemas.ts             # Shared Zod schemas for all API routes
├── tests/
│   ├── unit/
│   │   ├── split.test.ts
│   │   ├── settlement.test.ts
│   │   ├── password-session.test.ts
│   │   ├── file-validation.test.ts
│   │   ├── local-extractor.test.ts
│   │   └── local-storage.test.ts
│   └── integration/
│       ├── test-helpers.ts            # :memory: DB + temp storage dir + request helpers
│       ├── auth-trip-rbac.test.ts
│       ├── expense-summary.test.ts
│       └── receipt-export.test.ts
├── .env.example
├── .gitignore
├── package.json
├── tsconfig.json
└── README.md
```

---

## 2. Database Schema & SQLite Strategy

### 2.1 SQLite Runtime Configuration (`src/lib/db/connection.ts`)
ทุกครั้งที่เปิด `DatabaseSync` (ทั้งไฟล์จริงและ `:memory:`):
```sql
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
PRAGMA journal_mode = WAL;     -- เฉพาะ file-backed DB (skip บน :memory:)
PRAGMA synchronous = NORMAL;   -- เฉพาะ file-backed DB
```
- **Singleton & Auto-Init:** `getDb()` ใช้ `globalThis` cache ใน dev mode เพื่อป้องกันเปิดหลาย connection ระหว่าง Next.js HMR และรัน `runMigrations(db)` อัตโนมัติเมื่อเปิดครั้งแรก (idempotent ผ่านตาราง `schema_migrations`)
- **Primary Keys:** ใช้ `UUID v4` (`crypto.randomUUID()`) เก็บเป็น `TEXT` เพื่อความปลอดภัย (ไม่เดา sequential ID ได้) และเข้ากันกับทุก provider
- **Timestamps:** เก็บเป็น UTC ISO-8601 (`YYYY-MM-DDTHH:MM:SS.sssZ`) ใน `TEXT` และวันที่ค่าใช้จ่าย/ทริปเก็บเป็น `YYYY-MM-DD`

### 2.2 Complete SQLite DDL (`src/lib/db/migrations/0001_init.sql`)

```sql
-- Trip Slip Keeper — Initial Schema Migration (0001_init.sql)
-- Requires PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  avatar_color TEXT NOT NULL DEFAULT '#0B625B',
  auth_provider TEXT NOT NULL DEFAULT 'local' CHECK (auth_provider IN ('local')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 2. Sessions (Opaque DB-backed session tokens; stores SHA-256 hash only)
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

-- 3. Trips
CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  destination TEXT NOT NULL DEFAULT '' CHECK (length(destination) <= 120),
  start_date TEXT NOT NULL CHECK (length(start_date) = 10),
  end_date TEXT NOT NULL CHECK (length(end_date) = 10 AND end_date >= start_date),
  currency TEXT NOT NULL CHECK (currency IN ('THB', 'USD', 'EUR', 'GBP', 'SGD', 'MYR', 'AUD', 'JPY', 'KRW', 'VND')),
  budget_minor INTEGER CHECK (budget_minor IS NULL OR budget_minor >= 0),
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  storage_mode TEXT NOT NULL DEFAULT 'local_fallback' CHECK (storage_mode IN ('google_drive', 'local_fallback')),
  drive_folder_id TEXT,
  drive_receipts_folder_id TEXT,
  drive_exports_folder_id TEXT,
  drive_sync_status TEXT NOT NULL DEFAULT 'local_only' CHECK (drive_sync_status IN ('synced', 'syncing', 'sync_failed', 'local_only')),
  drive_sync_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_trips_owner_id ON trips(owner_id);

-- 4. Trip Members (Soft-remove via left_at preserves historical expense/settlement integrity)
CREATE TABLE IF NOT EXISTS trip_members (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  role TEXT NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
  joined_at TEXT NOT NULL,
  left_at TEXT,
  UNIQUE (trip_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_trip_members_user_active ON trip_members(user_id, left_at);
CREATE INDEX IF NOT EXISTS idx_trip_members_trip_active ON trip_members(trip_id, left_at);

-- 5. Trip Invites
CREATE TABLE IF NOT EXISTS trip_invites (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  code_hash TEXT NOT NULL UNIQUE,
  code_display TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('editor', 'viewer')),
  target_email TEXT COLLATE NOCASE,
  max_uses INTEGER NOT NULL DEFAULT 10 CHECK (max_uses BETWEEN 1 AND 100),
  uses_count INTEGER NOT NULL DEFAULT 0 CHECK (uses_count >= 0 AND uses_count <= max_uses),
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_trip_invites_trip_id ON trip_invites(trip_id);

-- 6. Expenses
CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
  merchant TEXT NOT NULL DEFAULT '' CHECK (length(merchant) <= 120),
  expense_date TEXT NOT NULL CHECK (length(expense_date) = 10),
  category TEXT NOT NULL CHECK (category IN ('food', 'transport', 'hotel', 'shopping', 'activity', 'other')),
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL CHECK (currency IN ('THB', 'USD', 'EUR', 'GBP', 'SGD', 'MYR', 'AUD', 'JPY', 'KRW', 'VND')),
  paid_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  split_type TEXT NOT NULL CHECK (split_type IN ('equal', 'custom')),
  note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 1000),
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_expenses_trip_date ON expenses(trip_id, expense_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_trip_category ON expenses(trip_id, category);
CREATE INDEX IF NOT EXISTS idx_expenses_trip_paid_by ON expenses(trip_id, paid_by);

-- 7. Expense Splits (Exact minor units per participant; Σ share_minor = expense.amount_minor enforced in service transaction)
CREATE TABLE IF NOT EXISTS expense_splits (
  id TEXT PRIMARY KEY,
  expense_id TEXT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  share_minor INTEGER NOT NULL CHECK (share_minor >= 0),
  UNIQUE (expense_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_expense_splits_expense_id ON expense_splits(expense_id);
CREATE INDEX IF NOT EXISTS idx_expense_splits_user_id ON expense_splits(user_id);

-- 8. Receipts (Created on upload/extract; linked to expense_id on confirm; ON DELETE SET NULL preserves receipt if expense deleted)
CREATE TABLE IF NOT EXISTS receipts (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  expense_id TEXT REFERENCES expenses(id) ON DELETE SET NULL,
  uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  original_file_name TEXT NOT NULL,
  safe_file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0),
  storage_mode TEXT NOT NULL CHECK (storage_mode IN ('google_drive', 'local_fallback')),
  local_path TEXT,
  drive_file_id TEXT,
  drive_web_view_link TEXT,
  sync_status TEXT NOT NULL CHECK (sync_status IN ('synced', 'syncing', 'sync_failed', 'local_only')),
  sync_error TEXT,
  ai_provider TEXT NOT NULL CHECK (ai_provider IN ('local', 'openai', 'gemini')),
  ai_status TEXT NOT NULL CHECK (ai_status IN ('pending', 'scanning', 'ai_extracted', 'needs_review', 'local_fallback', 'failed')),
  ai_draft_json TEXT,
  ai_raw_result TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_receipts_trip_created ON receipts(trip_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_receipts_expense_id ON receipts(expense_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_receipts_unique_expense ON receipts(expense_id) WHERE expense_id IS NOT NULL;

-- 9. Exports (History of exported CSV/JSON reports saved to Drive or Local Mirror)
CREATE TABLE IF NOT EXISTS exports (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  format TEXT NOT NULL CHECK (format IN ('csv', 'json')),
  date_from TEXT,
  date_to TEXT,
  file_name TEXT NOT NULL,
  storage_mode TEXT NOT NULL CHECK (storage_mode IN ('google_drive', 'local_fallback')),
  local_path TEXT,
  drive_file_id TEXT,
  drive_web_view_link TEXT,
  sync_status TEXT NOT NULL CHECK (sync_status IN ('synced', 'syncing', 'sync_failed', 'local_only')),
  sync_error TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_exports_trip_created ON exports(trip_id, created_at DESC);
```

### 2.3 Entity Relationships Summary
- `users 1──* sessions`
- `users 1──* trip_members *──1 trips` (compound unique `(trip_id, user_id)`, active check `left_at IS NULL`)
- `trips 1──* trip_invites`
- `trips 1──* expenses 1──* expense_splits`
- `trips 1──* receipts` และ `expenses 1──0..1 receipts` (unique partial index แนะนำเพิ่ม: `CREATE UNIQUE INDEX IF NOT EXISTS idx_receipts_unique_expense ON receipts(expense_id) WHERE expense_id IS NOT NULL;` เพื่อให้ 1 expense ผูกได้สูงสุด 1 receipt ใน MVP v1)
- `trips 1──* exports`

---

## 3. Authentication, Security & Error Contract

### 3.1 Password & Session Specification
- **Password Hashing (`src/lib/auth/password.ts`):**
  - ใช้ `node:crypto.scrypt` แบบ async (`util.promisify` / Promise wrapper)
  - Parameters: `salt = crypto.randomBytes(16)`, `keylen = 64`, `r = 8`, `p = 1`, `N = env.SCRYPT_N` (default `16384` สำหรับ local dev/test เร็ว ~25ms; production แนะนำตั้ง `SCRYPT_N=131072` และกำหนด `maxmem = Math.max(32 * 1024 * 1024, 256 * N * r)` เพื่อป้องกัน `ERR_CRYPTO_INVALID_SCRYPT_PARAMS`)
  - Format ที่เก็บใน `users.password_hash`: `scrypt$<N>$<r>$<p>$<salt_hex>$<hash_hex>`
  - Verification: แยกพารามิเตอร์จาก string แล้ว derive ใหม่และเปรียบเทียบด้วย `crypto.timingSafeEqual`
- **Session Cookie (`src/lib/auth/session.ts`):**
  - Token: `crypto.randomBytes(32).toString('base64url')`
  - DB Storage: เก็บเฉพาะ `token_hash = sha256(token)` ใน `sessions`
  - Cookie Name: `tsk_session`
  - Attributes: `HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000` (30 วัน หรือตาม `SESSION_TTL_DAYS`)
  - `Secure` flag: เปิดเฉพาะเมื่อ `process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === 'true'` เพื่อให้ทำงานได้ทั้ง `http://localhost:3000` และ HTTPS production
- **CSRF Protection (`assertSameOrigin`):**
  - ทุก state-changing route (`POST`, `PATCH`, `PUT`, `DELETE`) ตรวจว่าหากมี header `Origin` (หรือ `Referer`) ต้องมี host ตรงกับ `Host` (หรือ `X-Forwarded-Host`) ของ request มิฉะนั้นตอบ `403 CSRF_REJECTED`
- **Rate Limiting (`src/lib/auth/rate-limit.ts`):**
  - In-memory sliding window ต่อ IP/key (ปิดหรือปรับ limit สูงขึ้นได้ผ่าน `DISABLE_RATE_LIMIT=true` ใน unit/integration test):
    - `POST /api/auth/login`: 15 req / 5 นาที
    - `POST /api/auth/register`: 10 req / 15 นาที
    - `POST /api/invites/preview` & `POST /api/invites/redeem`: 20 req / 5 นาที

### 3.2 Standard Error Envelope
ทุก API Error Response ใช้โครงสร้างเดียว:
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบช่องที่ระบุ",
    "details": {
      "fieldErrors": {
        "endDate": ["วันสิ้นสุดต้องไม่น้อยกว่าวันเริ่มต้น"]
      }
    }
  }
}
```
| HTTP Status | `error.code` | กรณีการใช้งาน |
|---|---|---|
| `400` | `BAD_REQUEST` | JSON parse ล้มเหลว, multipart body ผิดรูปแบบ |
| `401` | `UNAUTHENTICATED` | ไม่มี cookie `tsk_session`, session หมดอายุ หรือถูก revoke |
| `401` | `INVALID_CREDENTIALS` | อีเมลหรือรหัสผ่านไม่ถูกต้อง (generic message) |
| `403` | `FORBIDDEN` | ไม่ใช่ active member หรือ role ไม่ได้รับอนุญาต |
| `403` | `CSRF_REJECTED` | Origin/Referer ไม่ตรงกับ Host |
| `404` | `NOT_FOUND` | ไม่พบ trip, expense, receipt, member หรือ invite |
| `409` | `CONFLICT` | อีเมลซ้ำตอนสมัคร, พยายามเปลี่ยน `trip.currency` เมื่อมี expense แล้ว |
| `413` | `PAYLOAD_TOO_LARGE` | ไฟล์ใบเสร็จเกิน `MAX_UPLOAD_BYTES` (10 MiB) |
| `415` | `UNSUPPORTED_MEDIA_TYPE` | ไฟล์ไม่ใช่ JPEG/PNG/WebP ตาม magic bytes หรือเป็น SVG |
| `422` | `VALIDATION_ERROR` | Zod schema fail, split sum ไม่เท่า `amountMinor`, `endDate < startDate`, invite หมดอายุ/ครบจำนวน/ถูกยกเลิก, owner พยายามลบหรือลดสิทธิ์ตัวเอง |
| `429` | `RATE_LIMITED` | เกิน rate limit |
| `500` | `INVARIANT_VIOLATION` | ตรวจพบ `Σ Net !== 0` |
| `500` | `INTERNAL_ERROR` | ข้อผิดพลาดภายในที่ไม่ได้คาดหมาย (ห้ามส่ง stack trace) |

---

## 4. Complete API Route Contracts

> ทุก route ด้านล่างต้องมี `export const runtime = 'nodejs';`  
> ทุก route ยกเว้น `/api/health`, `/api/auth/register`, `/api/auth/login` ต้องผ่าน `requireAuth()`

### 4.1 System & Auth Endpoints

| Method & Path | Auth / Role | Request Schema (Zod) | Success Response |
|---|---|---|---|
| `GET /api/health` | Public | — | `200` `{ ok: true, db: "ok", providers: { ai, storage }, demoMode: boolean }` |
| `POST /api/auth/register` | Public | `{ name: string(1..80), email: email, password: string(8..128) }` | `201` + `Set-Cookie: tsk_session` `{ user: UserDTO }` |
| `POST /api/auth/login` | Public | `{ email: email, password: string(1..128) }` | `200` + `Set-Cookie: tsk_session` `{ user: UserDTO }` |
| `POST /api/auth/logout` | Auth | — | `200` + clear `tsk_session` `{ ok: true }` |
| `GET /api/auth/me` | Auth | — | `200` `{ user: UserDTO, providers: { ai: "local"|"openai"|"gemini", storage: "local"|"google_drive" }, demoMode: boolean }` |

**`UserDTO`:**
```ts
type UserDTO = {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  createdAt: string;
};
```

### 4.2 Trip Endpoints

| Method & Path | Auth / Role | Request Schema (Zod) | Success Response |
|---|---|---|---|
| `GET /api/trips` | Auth | — | `200` `{ trips: TripListItemDTO[] }` |
| `POST /api/trips` | Auth | `{ name: string(1..120), destination?: string(0..120), startDate: YYYY-MM-DD, endDate: YYYY-MM-DD (>= startDate), currency: CurrencyCode, budgetMinor?: int >= 0 \| null }` | `201` `{ trip: TripDetailDTO, initialInvite: InviteDTO }` |
| `GET /api/trips/[tripId]` | Member (`owner`/`editor`/`viewer`) | — | `200` `{ trip: TripDetailDTO, kpis: TripKpisDTO }` |
| `PATCH /api/trips/[tripId]` | `owner` | Partial of `{ name, destination, startDate, endDate, currency, budgetMinor }` (reject currency change if `expenseCount > 0` -> `409`) | `200` `{ trip: TripDetailDTO }` |
| `DELETE /api/trips/[tripId]` | `owner` | — | `200` `{ deleted: true, tripId: string }` |

**`TripListItemDTO` & `TripDetailDTO` & `TripKpisDTO`:**
```ts
type TripListItemDTO = {
  id: string;
  name: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: CurrencyCode;
  budgetMinor: number | null;
  myRole: "owner" | "editor" | "viewer";
  totalExpenseMinor: number;
  memberCount: number;
  membersPreview: Array<{ userId: string; name: string; avatarColor: string }>;
  storageMode: "google_drive" | "local_fallback";
  driveFolderId: string | null;
  driveSyncStatus: "synced" | "syncing" | "sync_failed" | "local_only";
  createdAt: string;
};

type TripDetailDTO = TripListItemDTO & {
  ownerId: string;
  expenseCount: number;
  receiptCount: number;
  driveSyncError: string | null;
  updatedAt: string;
};

type TripKpisDTO = {
  currency: CurrencyCode;
  totalSpendMinor: number;
  myShareMinor: number;
  paidByMeMinor: number;
  sharedSpendMinor: number;
  myNetBalanceMinor: number;       // paidByMeMinor - myShareMinor
  budgetMinor: number | null;
  remainingBudgetMinor: number | null; // budgetMinor - totalSpendMinor when budgetMinor !== null
};
```

### 4.3 Invite & Member Endpoints

| Method & Path | Auth / Role | Request Schema (Zod) | Success Response |
|---|---|---|---|
| `POST /api/invites/preview` | Auth | `{ code: string(4..32) }` | `200` `{ valid: true, trip: { id, name, destination, startDate, endDate, currency, memberCount }, role: "editor"|"viewer", expiresAt: string, alreadyMember: boolean }` |
| `POST /api/invites/redeem` | Auth | `{ code: string(4..32) }` | `200` `{ tripId: string, role: "owner"|"editor"|"viewer", alreadyMember: boolean }` |
| `GET /api/trips/[tripId]/members` | Member | — | `200` `{ members: MemberDTO[], myRole: Role, invites?: InviteDTO[] }` *(คืน `invites` เฉพาะเมื่อ `myRole === 'owner'`)* |
| `GET /api/trips/[tripId]/invites` | `owner` | — | `200` `{ invites: InviteDTO[] }` |
| `POST /api/trips/[tripId]/invites` | `owner` | `{ role: "editor"|"viewer", targetEmail?: email \| "", expiresInDays?: int(1..30) default 7, maxUses?: int(1..100) default 10 }` | `201` `{ invite: InviteDTO, emailDelivery: { status: "not_configured"|"sent", note: string } }` |
| `DELETE /api/trips/[tripId]/invites/[inviteId]` | `owner` | — | `200` `{ revoked: true, inviteId: string }` |
| `PATCH /api/trips/[tripId]/members/[userId]` | `owner` | `{ role: "editor"|"viewer" }` *(ห้ามแก้ตัวเอง -> `422`)* | `200` `{ member: MemberDTO }` |
| `DELETE /api/trips/[tripId]/members/[userId]` | `owner` | — *(ห้ามลบตัวเอง -> `422`)* | `200` `{ removed: true, userId: string, historicalRecordsRetained: true }` |

**`MemberDTO` & `InviteDTO`:**
```ts
type MemberDTO = {
  userId: string;
  name: string;
  email: string;
  avatarColor: string;
  role: "owner" | "editor" | "viewer";
  joinedAt: string;
  isCurrentUser: boolean;
};

type InviteDTO = {
  id: string;
  tripId: string;
  code: string;                 // แสดงเฉพาะให้ owner เพื่อกด copy
  role: "editor" | "viewer";
  targetEmail: string | null;
  maxUses: number;
  usesCount: number;
  expiresAt: string;
  revokedAt: string | null;
  status: "active" | "expired" | "exhausted" | "revoked";
  createdAt: string;
};
```

### 4.4 Expense Endpoints

| Method & Path | Auth / Role | Request Schema (Zod) | Success Response |
|---|---|---|---|
| `GET /api/trips/[tripId]/expenses` | Member | Query: `search?`, `category?`, `memberId?`, `paidBy?`, `dateFrom?`, `dateTo?`, `receiptStatus?`, `sort?` (`date_desc`\|`date_asc`\|`amount_desc`\|`amount_asc`), `limit?` (1..500, default 100), `offset?` (>=0) | `200` `{ items: ExpenseListItemDTO[], totalCount: number, filteredTotalMinor: number, currency: CurrencyCode }` |
| `POST /api/trips/[tripId]/expenses` | `owner`/`editor` | `CreateExpenseSchema` (ด้านล่าง) | `201` `{ expense: ExpenseDetailDTO }` |
| `GET /api/trips/[tripId]/expenses/[expenseId]` | Member | — | `200` `{ expense: ExpenseDetailDTO }` |
| `PATCH /api/trips/[tripId]/expenses/[expenseId]` | `owner`/`editor` | `UpdateExpenseSchema` | `200` `{ expense: ExpenseDetailDTO }` |
| `DELETE /api/trips/[tripId]/expenses/[expenseId]` | `owner`/`editor` | — | `200` `{ deleted: true, expenseId: string, detachedReceiptId: string \| null }` |

**`CreateExpenseSchema` (Zod Contract):**
```ts
const SplitInputSchema = z.object({
  userId: z.string().uuid(),
  shareMinor: z.number().int().min(0),
});

const CreateExpenseSchema = z.object({
  title: z.string().trim().min(1).max(160),
  merchant: z.string().trim().max(120).optional().default(""),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  category: z.enum(["food", "transport", "hotel", "shopping", "activity", "other"]),
  amountMinor: z.number().int().min(1).max(99_999_999_99),
  currency: z.enum(["THB", "USD", "EUR", "GBP", "SGD", "MYR", "AUD", "JPY", "KRW", "VND"]),
  paidBy: z.string().uuid(),
  splitType: z.enum(["equal", "custom"]),
  // สำหรับ equal: ส่ง splitMemberIds (ถ้าไม่ส่งให้ใช้ active members ทั้งหมดของทริป)
  splitMemberIds: z.array(z.string().uuid()).min(1).optional(),
  // สำหรับ custom: ส่ง splits ที่ผลรวม shareMinor === amountMinor
  splits: z.array(SplitInputSchema).min(1).optional(),
  note: z.string().trim().max(1000).optional().default(""),
  receiptId: z.string().uuid().nullable().optional(),
});
```
- **Server-side Enforcement:**
  1. `currency` ต้องเท่ากับ `trip.currency` มิฉะนั้น `422`.
  2. `paidBy` และสมาชิกทุกคนใน split ต้องเป็น active member ของทริป (ตอน `PATCH` อนุญาตให้คง removed member ที่เคยอยู่ในรายการนั้นได้).
  3. เมื่อ `splitType === 'equal'` คำนวณ `splits` ด้วย `calculateEqualSplits(amountMinor, splitMemberIds)` ฝั่งเซิร์ฟเวอร์เสมอ.
  4. เมื่อ `splitType === 'custom'` ตรวจ `validateCustomSplits(amountMinor, splits)` ว่าไม่มี `userId` ซ้ำและ `Σ shareMinor === amountMinor`.
  5. หากมี `receiptId` ตรวจว่าอยู่ใน `tripId` เดียวกันและยังไม่ผูกกับ expense อื่น (หรือผูกกับ expense เดิมตอน `PATCH`) แล้วอัปเดต `receipts.expense_id = expense.id` ใน transaction เดียวกัน.

**`ExpenseListItemDTO` & `ExpenseDetailDTO`:**
```ts
type ExpenseSplitDTO = {
  userId: string;
  userName: string;
  avatarColor: string;
  active: boolean;
  shareMinor: number;
};

type ExpenseListItemDTO = {
  id: string;
  tripId: string;
  title: string;
  merchant: string;
  expenseDate: string;
  category: Category;
  amountMinor: number;
  currency: CurrencyCode;
  paidBy: { userId: string; name: string; avatarColor: string; active: boolean };
  splitType: "equal" | "custom";
  splitCount: number;
  myShareMinor: number;
  splits: ExpenseSplitDTO[];
  receipt: {
    id: string;
    aiStatus: AiStatus;
    aiProvider: AiProvider;
    storageMode: StorageMode;
    syncStatus: SyncStatus;
    imageUrl: string;
  } | null;
  note: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

type ExpenseDetailDTO = ExpenseListItemDTO & {
  receiptDetail: ReceiptDTO | null;
};
```

### 4.5 Receipt & AI Extraction Endpoints

| Method & Path | Auth / Role | Request | Success Response |
|---|---|---|---|
| `GET /api/trips/[tripId]/receipts` | Member | Query: `linked?` (`all`\|`linked`\|`unlinked`), `aiStatus?`, `syncStatus?` | `200` `{ receipts: ReceiptDTO[] }` |
| `POST /api/trips/[tripId]/receipts/extract` | `owner`/`editor` | `multipart/form-data` field `file` (JPEG/PNG/WebP, <= 10 MiB) | `201` `{ receipt: ReceiptDTO, draft: ReceiptDraft }` |
| `GET /api/trips/[tripId]/receipts/[receiptId]` | Member | — | `200` `{ receipt: ReceiptDTO }` |
| `GET /api/trips/[tripId]/receipts/[receiptId]/image` | Member | — | `200` binary image stream (`Content-Type`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, max-age=300`) |
| `POST /api/trips/[tripId]/receipts/[receiptId]/re-extract` | `owner`/`editor` | — | `200` `{ receipt: ReceiptDTO, draft: ReceiptDraft }` |
| `POST /api/trips/[tripId]/receipts/[receiptId]/retry-sync` | `owner`/`editor` | — | `200` `{ receipt: ReceiptDTO }` |
| `DELETE /api/trips/[tripId]/receipts/[receiptId]` | `owner`/`editor` | — | `200` `{ deleted: true, receiptId: string }` |

**`ReceiptDTO`:**
```ts
type ReceiptDTO = {
  id: string;
  tripId: string;
  expenseId: string | null;
  expenseSummary: {
    id: string;
    title: string;
    expenseDate: string;
    amountMinor: number;
    currency: CurrencyCode;
  } | null;
  originalFileName: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  fileSizeBytes: number;
  storageMode: "google_drive" | "local_fallback";
  syncStatus: "synced" | "syncing" | "sync_failed" | "local_only";
  syncError: string | null;
  driveFileId: string | null;
  driveWebViewLink: string | null;
  aiProvider: "local" | "openai" | "gemini";
  aiStatus: "pending" | "scanning" | "ai_extracted" | "needs_review" | "local_fallback" | "failed";
  aiDraft: ReceiptDraft | null;
  aiRawResult: Record<string, unknown> | null;
  imageUrl: string; // "/api/trips/<tripId>/receipts/<receiptId>/image"
  uploadedBy: { userId: string; name: string };
  createdAt: string;
  updatedAt: string;
};
```

### 4.6 Summary, Settlement & Export Endpoints

| Method & Path | Auth / Role | Request | Success Response |
|---|---|---|---|
| `GET /api/trips/[tripId]/summary` | Member | Query: `dateFrom?` (`YYYY-MM-DD`), `dateTo?` (`YYYY-MM-DD`) | `200` `TripSummaryDTO` |
| `GET /api/trips/[tripId]/exports` | Member | — | `200` `{ exports: ExportRecordDTO[] }` |
| `GET /api/trips/[tripId]/exports/download` | Member (รวม `viewer`) | Query: `format=csv\|json` (default `csv`), `dateFrom?`, `dateTo?` | `200` binary download (`text/csv; charset=utf-8` พร้อม BOM หรือ `application/json`) + `Content-Disposition: attachment` |
| `POST /api/trips/[tripId]/exports` | `owner`/`editor` | `{ format: "csv"\|"json", dateFrom?: YYYY-MM-DD, dateTo?: YYYY-MM-DD }` | `201` `{ exportRecord: ExportRecordDTO, downloadUrl: string }` |

**`ExportRecordDTO`:**
```ts
type ExportRecordDTO = {
  id: string;
  tripId: string;
  format: "csv" | "json";
  dateFrom: string | null;
  dateTo: string | null;
  fileName: string;
  storageMode: "google_drive" | "local_fallback";
  syncStatus: "synced" | "syncing" | "sync_failed" | "local_only";
  syncError: string | null;
  driveFileId: string | null;
  driveWebViewLink: string | null;
  createdBy: { userId: string; name: string };
  createdAt: string;
};
```

**`TripSummaryDTO`:**
```ts
type TripSummaryDTO = {
  tripId: string;
  currency: CurrencyCode;
  period: { dateFrom: string | null; dateTo: string | null };
  totals: TripKpisDTO & { expenseCount: number };
  byCategory: Array<{
    category: Category;
    totalMinor: number;
    count: number;
    percentage: number; // 0..100 rounded to 1 decimal
  }>;
  byDay: Array<{
    date: string;       // YYYY-MM-DD
    totalMinor: number;
    count: number;
  }>;
  byMember: Array<{
    userId: string;
    name: string;
    email: string;
    avatarColor: string;
    active: boolean;
    paidMinor: number;
    shareMinor: number;
    netMinor: number;   // paidMinor - shareMinor
  }>;
  settlements: {
    advisoryOnly: true;
    transfers: Array<{
      fromUserId: string;
      fromName: string;
      toUserId: string;
      toName: string;
      amountMinor: number;
    }>;
  };
  insight: {
    summaryText: string;
    highlights: string[];
    provider: "local" | "openai" | "gemini";
    generatedFromFacts: true;
  };
  invariant: {
    sumNetMinor: 0;
    balanced: true;
  };
};
```

---

## 5. Provider Interfaces & Environment Specification

### 5.1 AI Receipt Extractor Interface (`src/lib/providers/ai/types.ts`)

```ts
export type ReceiptDraft = {
  expenseDate: string | null;          // YYYY-MM-DD or null
  merchant: string | null;
  category: Category | null;           // food|transport|hotel|shopping|activity|other|null
  totalMinor: number | null;           // integer minor units or null
  currency: CurrencyCode | null;       // ISO 4217 or null
  items: Array<{
    name: string;
    quantity?: number | null;
    totalMinor?: number | null;
  }>;
  confidence: Partial<
    Record<"expenseDate" | "merchant" | "category" | "totalMinor" | "currency", number>
  >;                                   // 0.0 .. 1.0
  needsReview: true;                   // MUST always be true (BR-12)
  provider: "local" | "openai" | "gemini";
  status: "ai_extracted" | "local_fallback" | "needs_review";
  warnings?: string[];                 // e.g., fallback reason or unreadable field hint
};

export interface ExtractReceiptInput {
  bytes: Uint8Array;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  originalFileName: string;
  tripCurrency: CurrencyCode;
  locale?: string;
}

export interface ReceiptExtractor {
  readonly providerName: "local" | "openai" | "gemini";
  extract(input: ExtractReceiptInput): Promise<{
    draft: ReceiptDraft;
    rawResult: Record<string, unknown>;
  }>;
}
```

#### Provider Implementations:
1. **`LocalReceiptExtractor` (`src/lib/providers/ai/local-extractor.ts`):**
   - **100% Offline, Fast (< 10ms), Deterministic, Zero Network Call** (ไม่ดาวน์โหลดโมเดลภายนอก)
   - แหล่งข้อมูลที่ตรวจสอบตามลำดับ:
     1. **Filename Hints:** parse ชื่อไฟล์เดิมด้วย regex แบบ deterministic เช่น:
        - วันที่: `(\d{4})[-_.](\d{2})[-_.](\d{2})` หรือ `(\d{8})` ที่เป็นวันที่จริง (confidence `0.7`)
        - สกุลเงิน: `(THB|USD|EUR|GBP|SGD|MYR|AUD|JPY|KRW|VND)` case-insensitive (confidence `0.75`, ถ้าไม่พบคืน `tripCurrency` ที่ confidence `0.4` พร้อม warning)
        - จำนวนเงิน: pattern ตัวเลขที่ติดมากับคำว่า `thb`, `baht`, `amt`, `total`, `_185.50`, `_1200` (แปลงเป็น minor units ตาม currency exponent; confidence `0.65`)
        - ชื่อร้าน & หมวดหมู่: จับคู่ keyword dictionary ภาษาไทย/อังกฤษ เช่น:
          - `food`: starbucks, cafe, coffee, ramen, sushi, restaurant, kfc, mcd, 7-eleven, 7eleven,อาหาร, กาแฟ, ข้าว, ร้าน
          - `transport`: grab, bolt, taxi, bts, mrt, arl, train, jr, suica, fuel, ptt, shell, flight, airline, รถ, แท็กซี่, น้ำมัน, ตั๋วเครื่องบิน
          - `hotel`: hotel, resort, host, airbnb, agoda, booking, inn, โรงแรม, ที่พัก
          - `shopping`: uniqlo, donki, mall, central, watsons, boots, shop, store, mart, ซื้อ, ช้อป
          - `activity`: ticket, museum, park, usj, disney, tour, spa, zoo, กิจกรรม, ตั๋วเข้าชม
     2. **Embedded Image Text Metadata:** สแกน PNG `tEXt` chunks หรือ JPEG COM/EXIF ASCII strings สั้นๆ (ไม่เกิน 16KB) เพื่อหา date (`YYYY:MM:DD` EXIF DateTimeOriginal) หรือ text hints ถ้ามี
   - หากไม่พบ field ใดชัดเจน ให้คืน `null` (ไม่เดาตัวเลขมั่ว) ตั้ง `needsReview: true`, `provider: "local"`, `status: "local_fallback"`, พร้อมข้อความ `warnings` ภาษาไทยที่ชัดเจน เช่น `"ทำงานในโหมด Local fallback (ออฟไลน์) — กรุณาตรวจสอบและกรอกข้อมูลใบเสร็จให้ครบก่อนบันทึก"`
2. **`OpenAIReceiptExtractor` (`src/lib/providers/ai/openai-extractor.ts`):**
   - เรียก `POST https://api.openai.com/v1/responses` ด้วย standard `fetch` (`Authorization: Bearer ${OPENAI_API_KEY}`, timeout `25_000ms`), ส่ง base64 data URL ใน `input_image` และ `text.format: { type: "json_schema", strict: true, schema: ... }`, validate ผลลัพธ์ผ่าน `ReceiptDraftSchema` (Zod) และบังคับ `needsReview: true`
3. **`GeminiReceiptExtractor` (`src/lib/providers/ai/gemini-extractor.ts`):**
   - เรียก `POST https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}` ด้วย standard `fetch` (timeout `25_000ms`), ส่ง `inline_data: { mime_type, data: base64 }` + `generationConfig: { responseMimeType: "application/json", responseSchema: ... }`, validate ผลลัพธ์ผ่าน `ReceiptDraftSchema` และบังคับ `needsReview: true`
4. **Safe Fallback Wrapper (`src/lib/providers/ai/index.ts`):**
   - หาก `AI_PROVIDER=openai` หรือ `gemini` แต่ไม่มี API key หรือเกิด timeout / HTTP error / invalid JSON ให้ catch error, บันทึก safe warning (ห้าม log API key), แล้ว fallback ไปเรียก `LocalReceiptExtractor` ทันทีพร้อมแนบ `warnings` แจ้งผู้ใช้

### 5.2 Storage Adapter Interface (`src/lib/providers/storage/types.ts`)

```ts
export type StoredFileResult = {
  storageMode: "google_drive" | "local_fallback";
  syncStatus: "synced" | "sync_failed" | "local_only";
  localPath: string | null;        // relative path under LOCAL_STORAGE_DIR
  driveFileId: string | null;
  driveWebViewLink: string | null;
  syncError: string | null;
};

export interface TripFolderResult {
  storageMode: "google_drive" | "local_fallback";
  syncStatus: "synced" | "sync_failed" | "local_only";
  folderId: string | null;
  receiptsFolderId: string | null;
  exportsFolderId: string | null;
  syncError: string | null;
}

export interface StorageAdapter {
  readonly mode: "google_drive" | "local_fallback";
  ensureTripFolder(input: { tripId: string; tripName: string }): Promise<TripFolderResult>;
  uploadReceipt(input: {
    tripId: string;
    receiptsFolderId: string | null;
    safeFileName: string;
    mimeType: string;
    bytes: Uint8Array;
  }): Promise<StoredFileResult>;
  uploadExport(input: {
    tripId: string;
    exportsFolderId: string | null;
    fileName: string;
    mimeType: string;
    bytes: Uint8Array;
  }): Promise<StoredFileResult>;
  readFile(input: {
    storageMode: "google_drive" | "local_fallback";
    localPath: string | null;
    driveFileId: string | null;
  }): Promise<Uint8Array>;
  deleteFile(input: {
    storageMode: "google_drive" | "local_fallback";
    localPath: string | null;
    driveFileId: string | null;
  }): Promise<void>;
}
```

#### Provider Implementations:
1. **`LocalDriveMirror` (`src/lib/providers/storage/local-mirror.ts`):**
   - เก็บไฟล์ภายใต้ `${LOCAL_STORAGE_DIR}/${tripId}/Receipts/${safeFileName}` และ `${LOCAL_STORAGE_DIR}/${tripId}/Exports/${fileName}` (ค่าเริ่มต้น `LOCAL_STORAGE_DIR=./storage/drive`)
   - ป้องกัน path traversal ด้วย `path.resolve` และยืนยันว่า path เป้าหมายอยู่ภายใต้ `path.resolve(LOCAL_STORAGE_DIR)` เสมอ
   - คืน `storageMode: "local_fallback"`, `syncStatus: "local_only"`, `folderId: "local:<tripId>"`
2. **`GoogleDriveAdapter` (`src/lib/providers/storage/google-drive.ts`):**
   - ใช้ standard `fetch` เรียก Google Drive API v3:
     - Token acquisition: หากตั้งค่า `GOOGLE_DRIVE_REFRESH_TOKEN` + `GOOGLE_DRIVE_CLIENT_ID` + `GOOGLE_DRIVE_CLIENT_SECRET` ให้ขอ access token จาก `https://oauth2.googleapis.com/token` (cache ใน memory ตาม `expires_in - 60s`) หรือใช้ `GOOGLE_DRIVE_ACCESS_TOKEN` เมื่อระบุโดยตรง
     - `ensureTripFolder`: สร้างโฟลเดอร์ทริปภายใต้ `GOOGLE_DRIVE_ROOT_FOLDER_ID` (ถ้ามี) และสร้างโฟลเดอร์ลูก `Receipts` กับ `Exports` ด้วย `POST https://www.googleapis.com/drive/v3/files` (`mimeType: "application/vnd.google-apps.folder"`)
     - `uploadReceipt` / `uploadExport`: เขียน local cache copy ไว้ใน `storage/drive/<tripId>/...` ด้วยเสมอ (เพื่อให้ `retry-sync` และ image streaming เร็วและไม่เสียไฟล์หาก Drive ล่ม) แล้วอัปโหลดขึ้น `POST https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink` หากสำเร็จคืน `syncStatus: "synced"`; หาก Drive API ล้มเหลวคืน `syncStatus: "sync_failed"` พร้อม `syncError` ที่ปลอดภัยและเก็บ `localPath` ไว้ให้กด `retry-sync` ได้
     - `readFile`: อ่านจาก `localPath` ก่อนถ้ามี มิฉะนั้นดึงจาก `GET https://www.googleapis.com/drive/v3/files/${driveFileId}?alt=media`

### 5.3 Environment Variable Specification (`.env.example`)

```env
# --- Core Application ---
APP_URL=http://localhost:3000
DATABASE_PATH=./data/trip-slip-keeper.sqlite
LOCAL_STORAGE_DIR=./storage/drive
MAX_UPLOAD_BYTES=10485760

# --- Auth & Security ---
# Set COOKIE_SECURE=true when serving over HTTPS outside NODE_ENV=production
COOKIE_SECURE=false
SESSION_TTL_DAYS=30
# scrypt cost parameter (16384 for fast local dev; 131072 recommended for production)
SCRYPT_N=16384
# Show demo account quick-fill callout on Login screen (set false in production)
DEMO_MODE=true

# --- AI Receipt Extraction & Insight Provider ---
# Options: local | openai | gemini (defaults to local when keys are absent)
AI_PROVIDER=local
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4.1-mini
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash

# --- Google Drive Storage Provider ---
# Options: local | google_drive (defaults to local when credentials are absent)
STORAGE_PROVIDER=local
GOOGLE_DRIVE_CLIENT_ID=
GOOGLE_DRIVE_CLIENT_SECRET=
GOOGLE_DRIVE_REFRESH_TOKEN=
GOOGLE_DRIVE_ACCESS_TOKEN=
GOOGLE_DRIVE_ROOT_FOLDER_ID=
```

---

## 6. Seed Data, Implementation Strategy & Testing Strategy

### 6.1 Seed Data (`src/lib/db/seed.ts` & `npm run db:seed`)
จัดเตรียมสคริปต์ seed แบบ idempotent (รันซ้ำได้ไม่สร้างข้อมูลซ้ำ) เพื่อให้เปิดแอปทดลองและให้ QA ทดสอบ Multi-User RBAC ได้ทันที:
- **3 บัญชีผู้ใช้ตัวอย่าง** (รหัสผ่านเดียวกันสำหรับ dev/QA เช่น `DemoPass123!`, แสดงเฉพาะเมื่อ `DEMO_MODE=true`):
  1. `alice@demo.local` (Alice — ชื่อแสดง `อลิซ`, Role `owner` ในทริปตัวอย่าง)
  2. `bob@demo.local` (Bob — ชื่อแสดง `บ็อบ`, Role `editor` ในทริปตัวอย่าง)
  3. `chloe@demo.local` (Chloe — ชื่อแสดง `โคลอี้`, Role `viewer` ในทริปตัวอย่าง)
- **1 ทริปตัวอย่าง:** `ทริปเชียงใหม่ 3 วัน 2 คืน` (`Chiang Mai`, `THB`, งบ `15,000.00` = `1_500_000` satang) พร้อม:
  - Invite code ตัวอย่างที่ใช้งานได้ 1 รหัส
  - 6 รายการค่าใช้จ่ายครอบคลุมหลายหมวด (`food`, `transport`, `hotel`, `activity`, `shopping`), ทั้ง `equal` และ `custom` split, มีผู้จ่ายทั้ง Alice และ Bob เพื่อให้เห็น Settlement ชัดเจน
  - 2 ใบเสร็จตัวอย่าง (สร้างไฟล์ PNG ขนาดเล็กจริงใน `storage/drive/<tripId>/Receipts/` พร้อม `ai_status: 'local_fallback'` และ `sync_status: 'local_only'`)

### 6.2 Implementation Order (Phase 3 Execution Blueprint)
1. **Scaffold & Config:** Next.js 16 + TypeScript strict + Tailwind 4 + Lucide + Zod + Design Tokens ใน `globals.css` + `.env.example` + `.gitignore`
2. **Core Domain & DB Layer:** `connection.ts`, `0001_init.sql`, `migrate.ts`, `money.ts`, `split.ts`, `settlement.ts`, `file-validation.ts`, `csv.ts`, Repositories ทั้ง 8 ตัว
3. **Auth & Providers:** `password.ts`, `session.ts`, `guard.ts`, `rate-limit.ts`, `LocalReceiptExtractor`, `OpenAIReceiptExtractor`, `GeminiReceiptExtractor`, `LocalDriveMirror`, `GoogleDriveAdapter`
4. **Services & API Routes:** Implement Services และ Route Handlers ครบตาม Section 4 (`export const runtime = 'nodejs'`)
5. **UI Components & Screens:** สร้าง Shared UI Components ตาม `UX_UI_DESIGN.md` แล้วประกอบ Screen 0 และ Screens A–G พร้อม Mobile 375px / Desktop 1280px responsive behavior และ WCAG AA accessibility
6. **Seed & Verification:** รัน seed, unit tests, API integration tests, typecheck, build และ smoke test บนเซิร์ฟเวอร์จริง

### 6.3 Testing & Verification Strategy
ใช้ Node built-in test runner (`node --test` + `tsx`) หรือ `vitest` (เลือก `vitest` หรือ `node --test` ที่ไม่ต้องมี native addon และรันบน Node 26.8.1 ได้สะอาด):
- **Scripts ที่ต้องมีใน `package.json`:**
  - `npm run dev` — รัน Next.js dev server
  - `npm run build` — production build
  - `npm run start` — production server
  - `npm run typecheck` — `tsc --noEmit`
  - `npm run db:migrate` — รัน migrations
  - `npm run db:seed` — เติมข้อมูลตัวอย่างแบบ idempotent
  - `npm run test` — รันทั้ง unit tests และ API integration tests
- **Unit Tests (`tests/unit/`):**
  1. `split.test.ts`: Equal split ลงตัว, Equal split มีเศษ (เช่น `10000 / 3 -> [3334, 3333, 3333]` ตาม `userId ASC`), self-only split, Custom split ถูกต้องและผลรวมไม่ตรง
  2. `settlement.test.ts`: คำนวณ Paid/Share/Net, `Σ Net = 0` invariant, multi-person greedy settlement <= `k-1` transfers, กรณีทุกคนสมดุล (`[]`), กรณีมี removed member ที่มีประวัติค่าใช้จ่าย
  3. `password-session.test.ts`: scrypt hash/verify, wrong password reject, session SHA-256 hash & expiry/revoke
  4. `file-validation.test.ts`: JPEG/PNG/WebP magic bytes ผ่าน; SVG, renamed text file, oversizing (> 10 MiB) ถูกปฏิเสธ; UUID safe filename
  5. `local-extractor.test.ts`: ทำงานออฟไลน์ 100%, parse filename hints (date/merchant/amount/currency/category), กรณีไม่มี hint คืน `null` ไม่เดามั่ว, `needsReview === true` เสมอ, `status === 'local_fallback'`
  6. `local-storage.test.ts`: สร้างโฟลเดอร์ `Receipts/` & `Exports/`, upload/read/delete, ป้องกัน path traversal
- **Integration Tests (`tests/integration/` ด้วย `:memory:` SQLite + temp storage dir):**
  1. `auth-trip-rbac.test.ts`: Register -> Login -> Create Trip -> Create Invite -> Preview/Redeem (Editor & Viewer) -> ตรวจ RBAC matrix ครบทุก role (`403` เมื่อไม่มีสิทธิ์, owner ลบ/ลดสิทธิ์ตัวเองไม่ได้, remove member รักษาประวัติเดิม)
  2. `expense-summary.test.ts`: CRUD expense (Equal + Custom) -> Multi-filter (category, member, paidBy, date, search, receiptStatus) -> Summary KPIs + Category + Daily + Member balances + Settlement + `Σ Net = 0` -> Currency lock (`409`) เมื่อมี expense แล้ว
  3. `receipt-export.test.ts`: Upload receipt -> Extract (`local_fallback`) -> Confirm expense linking `receiptId` -> Authenticated `/image` stream (`200` สำหรับ member, `403` สำหรับ non-member) -> Re-extract -> Retry-sync -> Delete expense detaches receipt -> CSV download (มี BOM + formula-injection safe, viewer โหลดได้) -> Save export to Drive/Local Mirror (owner/editor ได้ `201`, viewer ได้ `403`)
- **Gate 3 Verification Checklist ก่อนส่งมอบให้ QA:**
  - `npm run typecheck` ผ่าน 0 errors
  - `npm run test` ผ่าน 100% ทุก suite
  - `npm run build` ผ่านสะอาดไม่มี warning ร้ายแรงหรือ Edge-runtime leak
  - ทดสอบเปิดแอปจริงบน `http://localhost:3000` และยืนยัน `/api/health` ตอบ `200 OK`
