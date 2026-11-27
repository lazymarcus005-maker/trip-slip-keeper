# Trip Slip Keeper — Master Execution Plan & Integration Plan

**Repository:** `https://github.com/lazymarcus005-maker/trip-slip-keeper.git`  
**Shared Workspace:** `/Users/marcus/OpenBot/Shared/trip-slip-keeper`  
**Owner:** Orchestrator Agent  
**Source Spec:** `/Users/marcus/OpenBot/Shared/Transfers/c634b792-4e30-498d-b609-7938feff0fe2/pasted-text.txt`

---

## 1. Product Vision & Scope

**Trip Slip Keeper** เป็น Mobile-first Web Application สำหรับบันทึกและสรุปค่าใช้จ่ายระหว่างทริปเดินทาง รองรับการใช้งานร่วมกันหลายคน มี AI ช่วยอ่านรูปใบเสร็จ แสดงผลแบบ Card + Table ที่เรียบง่าย และรองรับการเก็บไฟล์ใบเสร็จ/รายงานบน Google Drive

### Delivery Scope (MVP v1 + Core High-Value Features from Spec)
1. **Authentication & Multi-User RBAC**
   - Register / Login / Logout (Session/JWT cookie-based, secure password hashing)
   - Trip roles: `owner`, `editor`, `viewer`
   - Invite members to trip (by email or invite code/link)
2. **Trip Management**
   - Create / View / Edit / Delete trip (name, destination, start_date, end_date, currency, optional budget)
   - Bind Google Drive folder ID per trip (auto-create via Drive provider or local adapter)
3. **Expense Recording + AI Receipt Extraction**
   - Manual expense creation, editing, deletion (respecting RBAC)
   - Receipt image upload (mobile camera/file picker)
   - AI Receipt Processing flow: Upload -> Extract (`date`, `merchant/title`, `category`, `amount`, `currency`, confidence/raw) -> User reviews/edits draft -> Confirm & Save Expense + Receipt metadata -> Store file in Google Drive (or local storage fallback)
   - Split support: equal split among selected/all members + custom split
4. **Expense List (Card + Table)**
   - Mobile-friendly Table & Card layout
   - Filters: `category`, `member`, `date` range, `paid_by`, receipt status
5. **Summary, Settlement & Export**
   - Summary Cards: Total Spend, My Spend / My Share, Paid by Me, Shared Spend, Remaining Budget / Outstanding
   - Category breakdown cards + Member breakdown table (Paid, Share, Balance)
   - Daily spend breakdown + Who-owes-whom minimum-transfer settlement suggestions
   - AI natural-language summary insights (e.g. top category, daily spend, net owed)
   - Export report (CSV/JSON) + save to Google Drive folder (or download locally)
6. **Receipts Management**
   - Receipts tab per trip: image preview, AI status, raw extraction details, Drive link/sync status

### Critical Environment & Integration Constraints
- **Runtime:** macOS with `Node v26.8.1`, `npm`, `sqlite3`, `python3`. (Verify native module compatibility on Node 26 — prefer pure JS or Node built-in `node:sqlite` if native C++ builds risk failure.)
- **Zero-Config Local Run + Real Pluggable Cloud Providers:**
  - No third-party API keys are pre-configured in the environment.
  - **Database:** Local SQLite database file (auto-initialized with schema + optional seed script) so the app runs immediately with `npm run dev` / `npm run start`.
  - **AI Receipt Provider:** Provider interface with:
    1. Real Vision LLM adapters (`GEMINI_API_KEY` and/or `OPENAI_API_KEY` via `.env`)
    2. Real local/fallback extraction adapter (filename/metadata/heuristic/local OCR fallback + clear status badge) so upload-extract-review-save works 100% end-to-end without external API keys.
  - **Google Drive Provider:** Provider interface with:
    1. Real Google Drive API v3 integration (`GOOGLE_DRIVE_*` OAuth2 / Service Account env vars) for per-trip folder creation, receipt file upload, and report export upload.
    2. Local Drive-mirror adapter (`./storage/drive/<tripId>/...`) when credentials are not configured, clearly showing storage mode (`google_drive` vs `local_fallback`) in UI & API metadata.
- **Security:** Never hardcode or commit secrets. Include `.env.example` documenting all optional integrations.

---

## 2. Team Roles & Directory Ownership

| Phase | Agent | Deliverable / Owned Paths |
|---|---|---|
| 0 | Orchestrator Agent | `docs/MASTER_PLAN.md`, Quality Gates, Integration, Final Git Delivery |
| 1A | Research Agent | `docs/RESEARCH.md` |
| 1B | UX/UI Pro Max Agent | `docs/UX_UI_DESIGN.md` |
| 2 | Analyst Architect Agent | `docs/URS_SRS.md`, `docs/TDS_ARCHITECTURE.md` |
| 3 | Software Engineer Agent | Application source code (`src/`, `package.json`, DB schema/migrations, unit & API tests, `README.md`, `.env.example`) |
| 4 | QA Engineer Agent | `docs/QA_REPORT.md` (functional, RBAC, AI/Drive fallback, mobile responsiveness, security, build/test verification) |

---

## 3. Execution Phases & Quality Gates

- **Gate 1 (After Phase 1A + 1B):**
  - Tech stack confirmed compatible with Node v26.8.1 without native build breakage.
  - UX/UI spec covers all 5 core screens (Home/Trip List, Trip Dashboard, Expense List, Add Expense + AI Draft Review, Summary & Settlement) + mobile 375px & desktop 1280px layouts.
- **Gate 2 (After Phase 2):**
  - Complete URS/SRS with acceptance criteria, RBAC matrix, split/settlement math rules.
  - Complete TDS with exact DB schema, REST/Route API contracts, error format, AI & Google Drive provider interfaces, and folder layout.
- **Gate 3 (After Phase 3):**
  - Clean `npm install`, `npm run build`, typecheck, and automated unit/integration tests pass.
  - Live app boots cleanly and serves all screens & APIs end-to-end.
- **Gate 4 (After Phase 4):**
  - QA verifies every core user journey, RBAC enforcement, receipt upload + AI extraction + confirm + save, summary/settlement calculations, Drive/local storage behavior, mobile viewport rendering, and security hygiene.
  - Any critical/high defects fixed and re-verified before commit & push.

---

## 4. Integration & Git Policy
- Single canonical repository: `/Users/marcus/OpenBot/Shared/trip-slip-keeper` (branch `main`).
- Do not commit `node_modules/`, `.next/`, `.env`, local SQLite runtime data, or uploaded test binaries (maintain clean `.gitignore`).
- Commit and push to `origin/main` only after Gate 4 passes.
