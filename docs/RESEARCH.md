# Trip Slip Keeper — Technical Research & Feasibility (Phase 1A)

**ตรวจสอบเมื่อ:** 27 พ.ย. 2026  
**เป้าหมาย:** ข้อเสนอ stack สำหรับ Analyst Architect Agent นำไปจัดทำ TDS โดยรองรับ local zero-config และ production แบบต่อ provider ได้

## ข้อเสนอที่ตัดสินใจได้ทันที

- **Web:** Next.js 16.x App Router + React 19 + TypeScript strict + Tailwind CSS 4.x; ใช้ Node.js runtime สำหรับทุก route ที่แตะ SQLite, filesystem หรือ provider และ pin รุ่น patch ผ่าน lockfile. Next.js 16.x อยู่ใน Active LTS และกำหนด Node ขั้นต่ำ 20.9; Node 26.8.1 ผ่านเงื่อนไข ([Next.js support policy](https://nextjs.org/support-policy), [installation](https://nextjs.org/docs/app/getting-started/installation)). Tailwind 4.x เป็นรุ่น stable; v4.3 เป็นรุ่นที่เอกสารผู้พัฒนาระบุไว้ ณ เวลาค้น ([Tailwind release notes](https://tailwindcss.com/blog)).
- **SQLite:** เริ่มด้วย `node:sqlite` `DatabaseSync` ที่มีอยู่ใน Node 26.8.1 จริง (ตรวจในเครื่องแล้ว) และใช้ SQL migrations แบบ versioned + repository modules ที่เรียก prepared statements. ไม่ต้องมี native add-on build. `node:sqlite` ยังมีสถานะ Release Candidate (Stability 1.2) ใน Node docs จึงควรแยก repository interface และทำ migration/back-up ให้ชัด เพื่อเปลี่ยน driver หรือย้าย PostgreSQL ได้ ([Node SQLite API](https://nodejs.org/api/sqlite.html)).
- **Sessions:** stateful opaque session token ใน HttpOnly cookie; hash token ก่อนเก็บใน DB. Password ใช้ `node:crypto.scrypt` แบบ async, random salt อย่างน้อย 16 bytes, เก็บพารามิเตอร์/เวอร์ชัน hash เพื่อ rehash ได้. ใช้ `Secure; HttpOnly; SameSite=Lax` (หรือ Strict ตาม flow), HTTPS ใน production, CSRF token/Origin check สำหรับ mutation. ไม่จำเป็นต้องเริ่มด้วย JWT.
- **AI:** `AI_PROVIDER=local|gemini|openai`; normalize ทุก provider เข้าสู่ schema เดียวและ Zod ตรวจซ้ำ. API key อยู่ server `.env` เท่านั้น. ไม่มี key ให้ใช้ local OCR แบบ Tesseract.js/WebAssembly แล้วจับคู่ regex/heuristics และแสดง badge `local_fallback`; ผู้ใช้ต้องตรวจ draft ก่อนบันทึก.
- **Drive:** adapter `GoogleDriveStorage` / `LocalDriveMirror`. เก็บ `drive_folder_id` ต่อ trip; บันทึก `provider`, `file_id/path`, `sync_status`, error/retry metadata ต่อไฟล์. Local ใช้ `storage/drive/<tripId>/` ซึ่งอยู่นอก git.
- **ยอดเงิน:** เก็บทุกยอดเป็น integer หน่วยย่อย (เช่น สตางค์) ไม่ใช้ floating point. คำนวณ paid/share/net ด้วยกฎเดียวกันทั้ง API และ UI; settlement ใช้ greedy debtor-creditor matching.

## 1. Web framework และ SQLite บน Node 26.8.1

### Framework

| ตัวเลือก | เหมาะกับ | ข้อแลกเปลี่ยนสำหรับงานนี้ |
|---|---|---|
| **Next.js App Router (แนะนำ)** | UI + server routes/actions ในแอปเดียว, responsive pages, auth/data boundary | ต้องกำหนด `runtime = 'nodejs'` ให้ routes ที่ใช้ `node:sqlite`; ห้ามนำ DB module เข้า Edge runtime. ใช้ server-side repository และ validate input ที่ขอบ API |
| React + Vite + Hono/Express/Fastify | แยก frontend/backend ชัดและยืดหยุ่น | ต้องประกอบ server, routing, session/cookies, API client และ deploy เพิ่มเอง; ไม่มีประโยชน์มากสำหรับ MVP ทีมเดียว |
| Remix/React Router Framework | full-stack React และ route-centric data flow | ทำได้ แต่ทีมต้องเลือก/ผูกแนวทาง DB, auth และ deploy แยกเช่นกัน; ไม่มีเหตุผลด้าน requirement ที่เหนือ Next.js |

Next.js 16 เป็น Active LTS; เริ่มจาก `create-next-app@latest` ที่สร้าง App Router, TypeScript และ Tailwind ให้ แล้วล็อก dependency versions ใน `package-lock.json`. ควรใช้ patch ล่าสุดของ major ที่รองรับ ณ วันเริ่ม implementation แทน pin เลข patch ในเอกสารวิจัย เพราะ patch/security fixes เปลี่ยนได้. Tailwind v4 ต้องใช้ browser สมัยใหม่ (Safari 16.4+, Chrome 111+, Firefox 128+); หากต้องรองรับ browser เก่ากว่านี้ เลือก v3.4 ([Tailwind upgrade guide](https://tailwindcss.com/docs/upgrade-guide)).

### Database/driver decision

| ตัวเลือก | Node 26 / native build | Migration / ergonomics | คำแนะนำ |
|---|---|---|---|
| **Node `node:sqlite`** | Built-in ไม่ต้อง compile dependency; มี `DatabaseSync` ในเครื่องที่ระบุ. API เป็น RC และ sync calls block event loop | SQL ตรงไปตรงมาและควบคุมได้; ต้องเขียน migration runner/types เอง | **ใช้ใน MVP** ที่โหลดเบาและ query สั้น. เปิด `foreign_keys`, ใช้ prepared statements, transactions, WAL สำหรับ local concurrency; ห้าม query ยาวใน request path |
| Drizzle + `node:sqlite` | Drizzle รองรับ driver นี้โดยตรง จึงไม่มี native driver เพิ่ม; ตรวจว่า package ที่ติดตั้งเป็น stable release ไม่ใช่ `rc` | Schema/type inference และ `drizzle-kit generate` → `migrate` สะดวก | ทางเลือกเมื่อ Drizzle รุ่น stable ที่ pin ได้พร้อม; ไม่จำเป็นต่อ MVP. เอกสาร driver แสดงการใช้ `node:sqlite` และไฟล์ migration ([Drizzle node:sqlite](https://orm.drizzle.team/docs/get-started/node-sqlite-new)) |
| Prisma + SQLite | Prisma มี engine/runtime, generator และ SQLite adapter; ความเสี่ยงไม่ได้เท่ากับ native C++ โดยตรงเสมอไป แต่ระบบซับซ้อนกว่า built-in. Prisma docs ไม่แนะนำ Current Node ที่ไม่ใช่ LTS ในรุ่น stable ที่ตรวจ; Prisma ORM 8 ยังเป็น RC และ SQLite experimental | Migrations/client tooling ดีมาก แต่เพิ่ม generation/config และ version coupling | **ยังไม่เลือก** สำหรับ Node 26.8.1 + zero-config; ประเมินใหม่เมื่อ Prisma รุ่น stable ระบุ Node 26 และ SQLite เป็น supported/stable ([Prisma system requirements](https://docs.prisma.io/docs/orm/reference/system-requirements), [Prisma 8 supported versions](https://www.prisma.io/docs/orm/supported-versions)) |
| `better-sqlite3` | Native addon; ต้องมี prebuilt binary ที่ตรงกับ Node/OS/arch หรือ compile toolchain | Sync API ดีและ ecosystem กว้าง | ไม่เลือกเป็นค่าเริ่มต้น เพราะขัดกับเป้าหมายเลี่ยง native build failure |

`node:sqlite` เป็น synchronous driver: เปิด connection เดียวแบบ server-only และหลีกเลี่ยง N+1/รายงานหนัก. ให้ DB URL/path configurable (`DATABASE_PATH=./data/trip-slip-keeper.sqlite`). สำหรับ multi-instance หรือ concurrent production load ให้ย้ายไป PostgreSQL ผ่าน repository interface; SQLite file ไม่ใช่ shared database สำหรับหลาย app instances.

**Migration/repository pattern:** เก็บ `src/db/migrations/0001_*.sql` และ `schema_migrations(version, applied_at)`. Boot/migration command ใช้ transaction, apply migrations ตามลำดับหนึ่งครั้ง, fail fast เมื่อ migration ขาด/ล้มเหลว; production ใช้ explicit `npm run db:migrate` ก่อน deploy ไม่ migrate แข่งกันทุก instance. แบ่ง `UserRepository`, `TripRepository`, `ExpenseRepository`, `ReceiptRepository`, `InviteRepository` รับ `Database`/transaction context; service layer ทำกฎ business (authorization, split, settlement) และไม่รั่ว SQL ไป UI. ทดสอบ repository ด้วย `:memory:` DB, service ด้วย repository ปลอม/in-memory fixture.

## 2. OCR ใบเสร็จ, extraction และ AI summary

### Contract กลาง

ให้ provider คืน JSON draft ตาม schema ที่ validate ฝั่งแอป:

```ts
type ReceiptDraft = {
  expenseDate: string | null;          // YYYY-MM-DD, ไม่เดาวันที่หากอ่านไม่ได้
  merchant: string | null;
  category: string | null;             // ค่าจาก category enum ของระบบ หรือ "other"
  totalMinor: number | null;            // integer เช่น สตางค์
  currency: string | null;              // ISO 4217 เช่น THB
  items: Array<{ name: string; quantity?: number | null; totalMinor?: number | null }>;
  confidence: Partial<Record<"expenseDate" | "merchant" | "category" | "totalMinor" | "currency", number>>;
  needsReview: boolean;
  provider: "openai" | "gemini" | "local";
  status: "ai_extracted" | "local_fallback" | "needs_review";
};
```

เก็บ `rawResponse`/OCR text เพื่อ audit แบบจำกัดสิทธิ์และระยะเวลา; ตัดข้อมูลไม่จำเป็น, ห้าม log รูป/secret. Confidence ที่โมเดลให้เป็นเพียงค่าประเมิน ไม่ใช่ calibrated probability; แอปตั้ง `needsReview=true` เสมอและให้คนยืนยันยอด/วันที่/สกุลเงิน. ห้าม AI บันทึก expense เอง: flow คือ upload → extract draft → ผู้ใช้แก้ → confirm → persist.

### Provider architecture

```text
ReceiptExtractor.extract({ bytes, mimeType, locale, tripCurrency })
  -> ReceiptDraft
  LocalReceiptExtractor | OpenAIReceiptExtractor | GeminiReceiptExtractor
```

- **OpenAI Vision:** ใช้ Responses API รับ `input_image` และขอ Structured Outputs JSON Schema; parse/validate response และจัดการ refusal/timeout/errors. ([Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create), [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses))
- **Gemini Vision:** ใช้ Google GenAI SDK ส่ง inline image/file และกำหนด `response_format` JSON Schema/Zod; parse ด้วย schema เดียวกัน. Gemini รองรับทั้ง image input และ structured JSON output. ([Gemini image understanding](https://ai.google.dev/gemini-api/docs/image-understanding), [structured output](https://ai.google.dev/gemini-api/docs/structured-output))
- **Local fallback ใช้ได้ทันที:** Tesseract.js ประมวลผล OCR ด้วย WebAssembly บน browser หรือ Node โดยไม่เรียก API; จากข้อความ OCR ใช้กฎค้นวัน/ยอดรวม/สกุลเงินและ alias ร้าน/หมวดที่มีในระบบ. ชื่อไฟล์และ EXIF ใช้เป็น hint เท่านั้น ไม่เชื่อถือเป็นข้อเท็จจริง. ถ้าไม่พบค่าชัดเจน คืน `null`, confidence ต่ำ, `local_fallback`, ไม่สร้างข้อมูลมั่ว. รองรับข้อความไทย/อังกฤษโดย bundle ภาษาเท่าที่จำเป็น. ([Tesseract.js](https://github.com/naptha/tesseract.js), [FAQ](https://github.com/naptha/tesseract.js/blob/master/docs/faq.md))
- **Config:** `AI_PROVIDER=local|openai|gemini`; `OPENAI_API_KEY`, `OPENAI_MODEL`, `GEMINI_API_KEY`, `GEMINI_MODEL`. ถ้าเลือก cloud provider แต่ไม่มี key/เกิด transient failure ให้ local fallback และตอบ status/provider ที่ชัดเจน. Keys ฝั่ง server only. OCR/LLM output เป็น untrusted data.

### Summary

ยอด/หมวด/รายวัน/ค้างจ่ายคำนวณจาก DB ด้วย deterministic service ก่อน แล้วสร้างประโยคสรุปจากตัวเลขที่คำนวณแล้ว เช่น “วันนี้ใช้ 2,350 บาท; อาหารสูงสุด; A ค้างชำระ 400 บาท”. AI (ถ้าเปิด provider) ทำเพียงเขียนสำนวนจาก facts ที่ส่งให้ ไม่คำนวณยอดใหม่ และ UI แสดงว่าเป็น generated insight. ไม่มี key ให้ใช้ template local ที่ผลลัพธ์แน่นอน. “ยอดค้างจ่าย” ระบุให้ชัดว่าเป็น net balance/settlement pending ไม่ใช่ยอดใบเสร็จที่ยังไม่จ่ายร้าน.

## 3. Google Drive API v3 และ storage adapters

```ts
interface StorageAdapter {
  ensureTripFolder(tripId: string, name: string): Promise<{ folderId: string; mode: string }>;
  uploadReceipt(input: { tripId: string; bytes: Uint8Array; mimeType: string; safeName: string }): Promise<StoredFile>;
  uploadExport(input: { tripId: string; bytes: Uint8Array; format: "csv" | "json" }): Promise<StoredFile>;
  deleteFile(fileId: string): Promise<void>;
}
```

- `Trip.drive_folder_id` เก็บ folder ID ของ provider; ถ้าเป็น local mirror เก็บ relative path + `storage_mode=local_fallback`. Folder แยก `Receipts/` และ `Exports/`; ตั้งชื่อจาก trip/date/UUID โดยไม่ใส่ชื่อผู้ใช้หรือข้อมูลส่วนตัวเกินจำเป็น.
- Google Drive v3 สร้าง folder ด้วย `files.create` (`mimeType: application/vnd.google-apps.folder`, `parents: [parentId]`). อัปโหลดไฟล์ผ่าน `files.create` พร้อม metadata/parent; ใช้ multipart สำหรับ ≤5 MB และ resumable สำหรับไฟล์ใหญ่/เครือข่ายมือถือไม่เสถียร. เก็บ file ID, webViewLink เฉพาะหากจำเป็น และ sync status; ไม่ตั้ง permission แบบ public. ([create files](https://developers.google.com/workspace/drive/api/guides/create-file), [upload](https://developers.google.com/workspace/drive/api/guides/manage-uploads), [files.create](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/create))
- **OAuth2 refresh token (แนะนำเมื่อ Drive เป็นของผู้ใช้):** user เชื่อมบัญชีผ่าน server-side authorization code + `state`, scope แคบที่สุด, `access_type=offline`; encrypt refresh token at rest. ผู้ใช้/เจ้าของทริปเลือกหรือสร้าง folder บน Drive ของตน. ใช้ token ของ trip owner ใน background upload; handle revoked/expired token และให้ reconnect. ([OAuth web server](https://developers.google.com/identity/protocols/oauth2/web-server))
- **Service account:** เหมาะกับแอปที่องค์กรควบคุม shared drive/พื้นที่จัดเก็บเดียว. Service account ไม่ได้เป็นเจ้าของไฟล์ใน personal My Drive และไม่มี storage quota; ต้องอัปโหลดเข้า Shared Drive หรือใช้ OAuth ในนามมนุษย์. จึงไม่ควรใช้เป็น default สำหรับทริปส่วนตัวหลายผู้ใช้. ([Drive create files](https://developers.google.com/workspace/drive/api/guides/create-file), [shared drives](https://developers.google.com/workspace/drive/api/guides/about-shareddrives))
- **Local mirror:** เมื่อไม่มี credentials สร้าง `storage/drive/<tripId>/Receipts` และ `Exports`; คืน `mode=local_fallback`, `sync_status=local_only` และแสดง badge ใน UI. ให้ผู้ใช้ดาวน์โหลด export ได้แม้ Drive ล้มเหลว. `.gitignore` ต้อง exclude database, uploads, mirror, `.env`.
- **Config:** เลือก `STORAGE_PROVIDER=local|google_drive`; Google env อย่างน้อย OAuth client ID/secret/redirect URI และ encrypted refresh token หรือ service account credential + shared drive ID/root folder ID. ไม่ส่ง credential ไป browser.

## 4. Multi-user Authentication และ RBAC

- **Session:** สุ่ม session secret 32 bytes, เก็บ hash + `user_id`, `created_at`, `expires_at`, `revoked_at`; rotate เมื่อ login/privilege change; invalidate row ตอน logout. Cookie `__Host-session` พร้อม Secure/HttpOnly/SameSite=Lax/Path=/ ไม่มี Domain. JWT ก็ทำได้ แต่ต้องจัดการ rotation/revocation; opaque DB-backed session ง่ายต่อ logout และ MVP. ([OWASP session guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html))
- **Password:** `scrypt` async จาก built-in `node:crypto`, unique random salt ≥16 bytes, เก็บ encoded parameters/hash, compare แบบ constant-time; tune work factor บนเครื่อง deploy. OWASP แนะนำ scrypt N=2^17, r=8, p=1 ขั้นต่ำเมื่อไม่มี Argon2id. ([Node crypto](https://nodejs.org/api/crypto.html), [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html))
- **Trip roles:** `owner`: แก้/ลบทริป, สมาชิก/คำเชิญ, expenses, export, Drive binding; `editor`: อ่าน/เพิ่ม/แก้ expenses/receipt/export; `viewer`: อ่าน trip/summary/receipt เท่านั้น. ทุก API ตรวจ membership+role ใน server/service layer ทุก request; UI ซ่อนปุ่มเป็นเพียง UX ไม่ใช่ authorization. `trip_members(trip_id,user_id,role)` unique compound key.
- **Invite:** MVP ให้ owner สร้าง invite code/link ด้วย CSPRNG, เก็บ hash ของ token, expiry, max uses, target email optional, role; redeem แล้วผูก user ที่ login กับ trip ใน transaction. ถ้ามี `INVITE_EMAIL_PROVIDER` ส่ง email; ไม่มี key ให้แสดง copyable invite code และสถานะ “email not configured”. ป้องกัน brute-force/rate limit และ revoke ได้.
- **CSRF/abuse:** ตรวจ Origin/Referer สำหรับ state-changing requests, CSRF token, rate limit login/invite, generic auth errors, email normalization/unique index, audit log สำหรับ role/invite changes. OAuth state ต้องสุ่มและตรวจกลับ.

## 5. Split และ minimum-transfer settlement

เก็บ `amount_minor` เป็น integer ตาม currency exponent (THB = satang; รองรับ currency ที่ไม่มี 2 decimals ด้วย metadata ของ currency). `expense_splits(expense_id,user_id,share_minor)` เก็บ custom share ที่ระบุชัด; `paid_by` เป็นผู้จ่ายจริง.

1. `Paid[u] = Σ expense.amount_minor` ที่ user เป็นผู้จ่าย.
2. `Share[u] = Σ expense_splits.share_minor` ของ expense ที่ user ร่วมรับผิดชอบ.
3. `Net[u] = Paid[u] - Share[u]`. ค่า `Net > 0` คือควรได้รับคืน; `Net < 0` คือควรจ่ายคืน.
4. ทุก expense ต้องมีผลรวม splits เท่ากับ amount พอดี (`Σ share_minor = amount_minor`). Equal split: `base=floor(amount_minor/n)`, `remainder=amount_minor mod n`; แจก +1 minor unit ให้สมาชิกเรียงตาม user ID (หรือ rotation ที่ deterministic) จำนวน remainder คน. Custom split: รับ integer minor units หรือ percentage; ถ้า percentage ใช้ largest remainder method โดย sort เศษมากไปน้อยและ tie-break ด้วย user ID เพื่อให้ผลรวมลงตัว.
5. ตรวจ invariant `Σ Net = 0`; หากไม่เป็นศูนย์ ปฏิเสธการสรุป/บันทึก split แทนการซ่อนเศษ.
6. **Greedy settlement:** แบ่งผู้ใช้เป็น debtors (`Net<0`) กับ creditors (`Net>0`), เรียงด้วยยอดคงเหลือมากไปน้อย (tie ด้วย user ID). จับคู่หัวทั้งสองฝั่ง โอน `min(debt, credit)`, หักยอดแล้วเลื่อนไปหัวถัดไปเมื่อเหลือ 0. ได้ไม่เกิน `n-1` transfer, ยอดรวมพอดีและ deterministic. คืนค่าเป็นคำแนะนำจาก net ปัจจุบัน ไม่ใช่ payment transaction; บันทึก snapshot ถ้าต้องการ settlement history.

## 6. Mobile UX และความปลอดภัยของไฟล์

- **Capture/upload:** ใช้ `<input type="file" accept="image/*" capture="environment">` เป็น hint ให้ browser มือถือเลือกกล้องหลัง; ยังคงมีปุ่ม “เลือกรูปจากเครื่อง” เพราะ `capture` behavior ขึ้นกับ browser/device. ([MDN capture](https://developer.mozilla.org/en-US/docs/Web/HTML/Attributes/capture))
- **Validation ฝั่ง server:** ตัวอย่าง MVP limit **10 MiB/ไฟล์** (configurable), ยอมรับ JPEG/PNG/WebP; ตรวจขนาดจริง, decode/signature (magic bytes), MIME และ extension ให้สอดคล้อง, ปฏิเสธ SVG/ไฟล์อื่น, re-encode รูปถ้าทำได้. client `accept` และ request Content-Type เชื่อถือไม่ได้. ตั้ง filename ใหม่ด้วย UUID + extension ที่ derive จากชนิดที่ตรวจแล้ว, ไม่ใช้ชื่อเดิมสร้าง path; จำกัดจำนวน/พื้นที่ต่อ user/trip และตรวจ authorization ก่อนรับไฟล์. ([OWASP File Upload](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html))
- **Responsive:** dashboard/summary ใช้ cards บนมือถือ; รายการ expense ใช้ card แสดง Date/Title/Category/Paid by/Amount/receipt status. ที่จอ ≥ tablet/desktop ใช้ semantic table พร้อม header, sort/filter; หลีกเลี่ยงบีบตารางแนวนอนโดยไม่บอกผู้ใช้. Form ใช้ amount/date/currency labels ชัด, touch target ใหญ่, validation inline, draft review ก่อน Save.
- **Zero-config boundaries:** local mode ทำงานได้โดย DB สร้างอัตโนมัติ, local OCR, local file mirror และ deterministic summaries. Cloud AI, Drive จริง และส่ง invite ทาง email ต้องตั้งค่า env/credentials; UI/API ต้องรายงาน provider mode อย่างตรงไปตรงมา.

## แหล่งอ้างอิงหลัก

- [Next.js 16 support policy](https://nextjs.org/support-policy), [installation requirements](https://nextjs.org/docs/app/getting-started/installation)
- [Tailwind CSS release notes](https://tailwindcss.com/blog), [v4 browser requirements](https://tailwindcss.com/docs/upgrade-guide)
- [Node.js SQLite API](https://nodejs.org/api/sqlite.html), [Node.js crypto API](https://nodejs.org/api/crypto.html)
- [Drizzle node:sqlite setup](https://orm.drizzle.team/docs/get-started/node-sqlite-new), [Prisma requirements](https://docs.prisma.io/docs/orm/reference/system-requirements), [Prisma supported versions](https://www.prisma.io/docs/orm/supported-versions)
- [OpenAI Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create), [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses)
- [Gemini image input](https://ai.google.dev/gemini-api/docs/image-understanding), [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output), [Tesseract.js](https://github.com/naptha/tesseract.js)
- [Google Drive create](https://developers.google.com/workspace/drive/api/guides/create-file), [upload](https://developers.google.com/workspace/drive/api/guides/manage-uploads), [OAuth web server](https://developers.google.com/identity/protocols/oauth2/web-server), [Shared Drives](https://developers.google.com/workspace/drive/api/guides/about-shareddrives)
- [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [file upload](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)
- [MDN `capture` attribute](https://developer.mozilla.org/en-US/docs/Web/HTML/Attributes/capture)
