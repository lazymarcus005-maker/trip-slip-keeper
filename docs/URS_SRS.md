# Trip Slip Keeper — User & Software Requirements Specification (URS / SRS)

**เอกสารอ้างอิง:** Phase 2 (Requirements Analysis)  
**สถานะ:** Baseline สำหรับ Implementation (Phase 3) และ QA Verification (Phase 4)  
**ความสอดคล้อง:** ยึดตามโจทย์ต้นฉบับ, `docs/MASTER_PLAN.md`, `docs/RESEARCH.md`, `docs/UX_UI_DESIGN.md` และมติ Orchestrator Gate 1  
**คู่เอกสารเทคนิค:** `docs/TDS_ARCHITECTURE.md`

---

## 1. Executive Summary & Scope

### 1.1 Product Vision
**Trip Slip Keeper** เป็น Mobile-first Web Application สำหรับบันทึก แบ่งจ่าย และสรุปค่าใช้จ่ายระหว่างทริปเดินทางร่วมกันหลายคน จุดเด่นคือลดขั้นตอนการกรอกข้อมูลด้วยการถ่ายหรืออัปโหลดรูปใบเสร็จให้ AI ช่วยอ่านข้อมูลเป็น Draft ให้ผู้ใช้ตรวจสอบและแก้ไขก่อนบันทึก แสดงผลแบบ **Card + Table** ที่อ่านง่ายทั้งบนมือถือ (`375px`) และเดสก์ท็อป (`1280px+`) พร้อมระบบจัดเก็บรูปใบเสร็จและรายงาน Export บน **Google Drive** (และโหมด **Local Drive Mirror** ที่ทำงานได้ทันทีโดยไม่ต้องตั้งค่า API key)

### 1.2 In-Scope (Delivery Scope: MVP v1 + Core Split / Settlement / Export / AI Summary)
1. **Authentication & Multi-User RBAC:** สมัครสมาชิก, เข้าสู่ระบบ, ออกจากระบบ (Cookie session `tsk_session`), บทบาทในทริป `owner` / `editor` / `viewer`, และการเชิญสมาชิกด้วย Invite Code
2. **Trip Management:** สร้าง แก้ไข ลบทริป (ชื่อทริป, ปลายทาง, วันเริ่ม-สิ้นสุด, สกุลเงินหลัก, งบประมาณแบบ optional), แสดง Trip List และ Trip Dashboard พร้อม KPI Cards
3. **Expense Recording & Split Engine:** เพิ่ม แก้ไข ลบค่าใช้จ่าย (Manual หรือจาก AI Draft), รองรับ **Equal Split** (หารเท่ากันแบบเลือกสมาชิกหรือหารคนเดียว) และ **Custom Split** (ระบุยอดต่อคนตรงหน่วยย่อย)
4. **Receipt Upload & AI Draft Extraction:** อัปโหลด/ถ่ายรูปใบเสร็จ, ตรวจความปลอดภัยไฟล์ฝั่งเซิร์ฟเวอร์, ดึงข้อมูลผ่าน Pluggable AI Extractor (`openai` | `gemini` | `local` fallback), แสดง Draft พร้อม Confidence เพื่อให้ผู้ใช้ตรวจและยืนยันก่อนบันทึก
5. **Expense List (Card + Table) & Filtering:** ค้นหาและกรองตาม Category, Member, Paid By, Date Range/Preset และ Receipt Status
6. **Summary, Settlement & AI Insights:** สรุปยอดรวม, แยกตามหมวดหมู่, รายวัน, ยอดสุทธิรายคน (Paid / Share / Net), คำแนะนำการโอนคืนแบบน้อยครั้งที่สุด (Greedy Minimum-Transfer Settlement), และข้อความสรุปเชิงภาษาธรรมชาติจากตัวเลขที่คำนวณจริง
7. **Export & Google Drive / Local Storage:** Export รายงาน CSV (UTF-8 BOM) และ JSON แบบดาวน์โหลดทันที หรือบันทึกเข้าโฟลเดอร์ทริป (`Receipts/`, `Exports/`) บน Google Drive API v3 / Local Drive Mirror พร้อมสถานะ sync และปุ่ม retry

### 1.3 Out-of-Scope (Deferred to v2)
- Multi-currency FX conversion ภายในทริปเดียว (MVP v1 ใช้สกุลเงินเดียวต่อทริป)
- Ownership transfer (การโอนสิทธิ์ `owner` ให้ผู้อื่น)
- Online payment execution / การบันทึกธุรกรรมโอนเงินจริง (Settlement เป็นคำแนะนำจากยอดสุทธิปัจจุบันเท่านั้น)
- Offline PWA queue / conflict sync เมื่อไม่มีอินเทอร์เน็ต
- Social OAuth login (Google/Apple Sign-in สำหรับบัญชีผู้ใช้) และ Export PDF/XLSX

---

## 2. Actors & RBAC Permission Matrix

### 2.1 System Actors
| Actor | คำอธิบาย |
|---|---|
| **Guest (Unauthenticated)** | ผู้ใช้ที่ยังไม่ได้เข้าสู่ระบบ เข้าได้เฉพาะหน้า Login / Register และ Health check |
| **Authenticated User** | ผู้ใช้ที่เข้าสู่ระบบแล้ว สามารถดูรายการทริปของตน สร้างทริปใหม่ และเข้าร่วมทริปผ่าน Invite Code |
| **Trip Owner (`owner`)** | เจ้าของทริป มีสิทธิ์สูงสุดในการตั้งค่าทริป ลบทริป จัดการสมาชิก/คำเชิญ รวมถึงจัดการค่าใช้จ่าย ใบเสร็จ และ Export |
| **Trip Editor (`editor`)** | สมาชิกที่ช่วยจดบันทึกได้ สร้าง/แก้ไข/ลบค่าใช้จ่าย อัปโหลด/อ่านซ้ำ/retry sync ใบเสร็จ และ Export ลง Drive หรือดาวน์โหลดได้ แต่จัดการทริปและสมาชิกไม่ได้ |
| **Trip Viewer (`viewer`)** | สมาชิกที่อ่านข้อมูลได้อย่างเดียว ดู Dashboard, Expenses, Summary, Members, Receipts และดาวน์โหลด Export CSV/JSON ลงเครื่องได้ แต่สร้าง/แก้ไข/ลบ/อัปโหลด/บันทึกขึ้น Drive ไม่ได้ |

### 2.2 RBAC Permission Matrix (Trip-Scoped Resources)
> **กฎเหล็ก (`BR-09`):** ทุกสิทธิ์ต้องถูกบังคับใช้ที่ Server/Service Layer ในทุก API Request โดยตรวจสอบจาก `trip_members` ที่ `left_at IS NULL` การซ่อนปุ่มบน UI เป็นเพียง UX เท่านั้น หากผู้ใช้ไม่มีสิทธิ์ Server ต้องตอบ `403 FORBIDDEN` (หรือ `401 UNAUTHENTICATED` หากยังไม่ล็อกอิน)

| Resource / Action | Owner | Editor | Viewer | Non-Member |
|---|:---:|:---:|:---:|:---:|
| ดูรายละเอียดทริปและ KPI (`GET /trips/:id`) | ✓ | ✓ | ✓ | — |
| แก้ไขข้อมูลทริป / งบประมาณ (`PATCH /trips/:id`) | ✓ | — | — | — |
| ลบทริป (`DELETE /trips/:id`) | ✓ | — | — | — |
| ดูรายชื่อสมาชิก (`GET /trips/:id/members`) | ✓ | ✓ | ✓ | — |
| ดู/สร้าง/ยกเลิก Invite Code (`GET/POST/DELETE .../invites`) | ✓ | — | — | — |
| เปลี่ยน Role สมาชิก (`PATCH .../members/:userId`) | ✓* | — | — | — |
| ลบสมาชิกออกจากทริป (`DELETE .../members/:userId`) | ✓* | — | — | — |
| ดูรายการ / ค้นหา / กรอง / ดูรายละเอียดค่าใช้จ่าย | ✓ | ✓ | ✓ | — |
| เพิ่ม / แก้ไข / ลบค่าใช้จ่าย (`POST/PATCH/DELETE .../expenses`) | ✓ | ✓ | — | — |
| อัปโหลดรูปใบเสร็จและสั่ง AI อ่าน (`POST .../receipts/extract`) | ✓ | ✓ | — | — |
| สั่ง AI อ่านใบเสร็จซ้ำ (`POST .../receipts/:rid/re-extract`) | ✓ | ✓ | — | — |
| ดูรายการใบเสร็จและรูปใบเสร็จ (`GET .../receipts`, `.../image`) | ✓ | ✓ | ✓ | — |
| กด Retry Sync ใบเสร็จ (`POST .../receipts/:rid/retry-sync`) | ✓ | ✓ | — | — |
| ลบใบเสร็จ (`DELETE .../receipts/:rid`) | ✓ | ✓ | — | — |
| ดู Summary, Settlement และ AI Insight (`GET .../summary`) | ✓ | ✓ | ✓ | — |
| ดาวน์โหลด Export CSV / JSON ลงเครื่อง (`GET .../exports/download`) | ✓ | ✓ | ✓ | — |
| บันทึก Export ลง Google Drive / Local Mirror (`POST .../exports`) | ✓ | ✓ | — | — |
| ดูประวัติการ Export (`GET .../exports`) | ✓ | ✓ | ✓ | — |

*\*หมายเหตุ: `owner` ไม่สามารถลดสิทธิ์หรือลบตัวเองออกได้ใน MVP v1 เพื่อป้องกันทริปไร้เจ้าของ (`BR-09`)*

---

## 3. Functional Requirements

### 3.1 Authentication & Session Management
| ID | Requirement | รายละเอียดและเงื่อนไข |
|---|---|---|
| **FR-01** | User Registration | ผู้ใช้กรอก `name` (1–80 ตัวอักษร), `email` (normalize เป็น lowercase + trim, ห้ามซ้ำ), `password` (>= 8 ตัวอักษร, UI มีช่อง `confirmPassword` และแสดงเกณฑ์รหัสผ่านก่อน error) ระบบ hash รหัสผ่านด้วย `node:crypto.scrypt` + random salt และสร้าง session `tsk_session` ทันทีเมื่อสำเร็จ |
| **FR-02** | User Login | ผู้ใช้เข้าสู่ระบบด้วย `email` และ `password` หากไม่ถูกต้องให้คืน `401 INVALID_CREDENTIALS` ด้วยข้อความทั่วไป ("อีเมลหรือรหัสผ่านไม่ถูกต้อง") โดยไม่เปิดเผยว่าอีเมลมีในระบบหรือไม่ |
| **FR-03** | User Logout | ผู้ใช้กดออกจากระบบ ระบบทำเครื่องหมาย `revoked_at` บน session row ใน DB และลบ cookie `tsk_session` ทันที |
| **FR-04** | Session & Mode Inspection | ระบบมี endpoint ตรวจสอบผู้ใช้ปัจจุบัน (`GET /api/auth/me`) คืนข้อมูลโปรไฟล์ผู้ใช้และสถานะ provider ปัจจุบัน (`ai`, `storage`, `demoMode`) เพื่อให้ Screen 0 และส่วนหัวแอปแสดงสถานะได้ตรงจริง |
| **FR-05** | Protected Navigation | ผู้ใช้ที่ยังไม่เข้าสู่ระบบและเปิดหน้า `/trips` หรือ `/trips/[tripId]` ต้องถูกนำไปยังหน้า `/login` (และกลับมาหน้าเดิมได้) ส่วนผู้ใช้ที่เข้าสู่ระบบแล้วเมื่อเปิด `/login` หรือ `/register` ให้พาไป `/trips` |

### 3.2 Trip Management
| ID | Requirement | รายละเอียดและเงื่อนไข |
|---|---|---|
| **FR-06** | Trip List (Screen A) | แสดงเฉพาะทริปที่ผู้ใช้เป็น active member (`left_at IS NULL`) ในรูปแบบ Card ระบุ: ชื่อทริป, ปลายทาง, ช่วงวันที่, ยอดรวมค่าใช้จ่ายพร้อมสกุลเงิน, จำนวนสมาชิก + AvatarStack (สูงสุด 3 คน + `+N`), Role badge ของผู้ใช้, Drive/Storage status badge และปุ่ม `เปิดทริป` |
| **FR-07** | Create Trip | ผู้ใช้สร้างทริปใหม่โดยระบุ `name` (required, 1–120 chars), `destination` (optional/string 0–120 chars), `startDate` (required, `YYYY-MM-DD`), `endDate` (required, `>= startDate`), `currency` (required, จากรายการสกุลเงินที่รองรับ เช่น `THB`, `USD`, `JPY`, `EUR`, `GBP`, `SGD`, `KRW`, `MYR`, `AUD`, `VND`), `budgetMinor` (optional, `>= 0`) เมื่อสร้างสำเร็จ ระบบเพิ่มผู้สร้างเป็น `owner`, สร้างโฟลเดอร์ทริปผ่าน `StorageAdapter` (`Receipts/`, `Exports/`), และสร้าง Invite Code เริ่มต้น 1 รหัส (role `editor`) ทันที |
| **FR-08** | Trip Dashboard Shell & KPI Cards (Screen B) | แสดงส่วนหัวทริป (ชื่อ, ปลายทาง, ช่วงวันที่, สกุลเงิน, storage badge) พร้อม KPI 4 การ์ด: (1) `ยอดรวมทริป (Total Spend)`, (2) `ส่วนของฉัน (My Share)`, (3) `ฉันจ่ายไป (Paid by Me)`, (4) `งบคงเหลือ (Remaining Budget)` เมื่อตั้งงบไว้ หรือ `ยอดสุทธิของฉัน (Net Balance)` พร้อมทิศทาง `รับคืน`/`ต้องจ่าย` เมื่อไม่ได้ตั้งงบ รวมถึง `Shared Spend` ในข้อมูลสรุป; มี 4 Tabs (`ค่าใช้จ่าย`, `สรุป`, `สมาชิก`, `ใบเสร็จ`) และ Sticky CTA `+ เพิ่มค่าใช้จ่าย` บนมือถือสำหรับ `owner`/`editor` |
| **FR-09** | Edit Trip | เฉพาะ `owner` แก้ไข `name`, `destination`, `startDate`, `endDate`, `budgetMinor` ได้ ส่วน `currency` แก้ไขได้เฉพาะเมื่อทริปยังไม่มีรายการค่าใช้จ่าย (`expenseCount === 0`) เท่านั้น มิฉะนั้นคืน `409 CONFLICT` |
| **FR-10** | Delete Trip | เฉพาะ `owner` ลบทริปได้ผ่าน Confirmation Dialog ที่ระบุชื่อทริปและผลกระทบ ระบบลบข้อมูลทริปและตารางลูกทั้งหมดใน DB (CASCADE) และลบไฟล์ใน storage แบบ best-effort |

### 3.3 Membership, Invites & RBAC
| ID | Requirement | รายละเอียดและเงื่อนไข |
|---|---|---|
| **FR-11** | Members View (Screen F) | แสดงจำนวนสมาชิกทั้งหมด (`สมาชิก N คน`) รายชื่อสมาชิกที่ active พร้อม Avatar, ชื่อ, อีเมล, Role badge (`Owner` / `Editor` / `Viewer` มีทั้ง icon และข้อความ) และวันที่เข้าร่วม สำหรับ `owner` แสดงส่วนจัดการ Invite Code และ controls เปลี่ยน role / ลบสมาชิก |
| **FR-12** | Create Invite Code | เฉพาะ `owner` สร้าง Invite Code ใหม่ได้ กำหนด `role` (`editor` หรือ `viewer`), `targetEmail` (optional), `expiresInDays` (default 7, ช่วง 1–30), `maxUses` (default 10, ช่วง 1–100) ระบบสุ่มรหัสด้วย CSPRNG แสดงให้ copy ได้ทันทีพร้อม toast `คัดลอกรหัสแล้ว` และหากกรอก email โดยไม่ได้ตั้งค่า `INVITE_EMAIL_PROVIDER` ให้คืนสถานะ `email_not_configured` อย่างตรงไปตรงมา |
| **FR-13** | Preview Invite | ผู้ใช้ที่ล็อกอินแล้วกรอก Invite Code เพื่อดูตัวอย่าง (`POST /api/invites/preview`) แสดงชื่อทริป, ปลายทาง, ช่วงวันที่, จำนวนสมาชิก และ role ที่จะได้รับก่อนกดยืนยันเข้าร่วม หาก code ผิด/หมดอายุ/ถูกยกเลิก/ครบจำนวนใช้ ให้แสดงข้อความแก้ไขได้ชัดเจน |
| **FR-14** | Redeem Invite | ผู้ใช้กดยืนยันเข้าร่วม (`POST /api/invites/redeem`) ระบบตรวจความถูกต้องของรหัส (รวมถึง `targetEmail` หากระบุไว้) เพิ่มผู้ใช้เข้า `trip_members` (หรือ reactivate หากเคยถูกลบออก) และเพิ่ม `uses_count` ใน transaction เดียวกัน หากเป็น active member อยู่แล้วให้ตอบสำเร็จแบบ idempotent พร้อม `alreadyMember: true` |
| **FR-15** | Revoke Invite & Update Role | เฉพาะ `owner` ยกเลิก Invite Code (`revoked_at`) และเปลี่ยน role ของสมาชิกอื่นระหว่าง `editor` กับ `viewer` ได้พร้อม feedback ทันที ไม่อนุญาตให้เปลี่ยน role ของตัวเองใน MVP v1 |
| **FR-16** | Remove Member | เฉพาะ `owner` ลบสมาชิกอื่นออกได้ผ่าน Confirmation Dialog ที่แจ้งว่า "ประวัติค่าใช้จ่ายเดิมของสมาชิกจะยังคงอยู่" ระบบทำ soft-remove (`left_at = CURRENT_TIMESTAMP`) เพื่อรักษาความถูกต้องของประวัติการจ่ายและสมดุลยอดสุทธิ (`BR-10`) และไม่อนุญาตให้ `owner` ลบตัวเอง |

### 3.4 Expense Recording & Splitting
| ID | Requirement | รายละเอียดและเงื่อนไข |
|---|---|---|
| **FR-17** | Manual Expense Creation (Screen D) | `owner` และ `editor` เพิ่มค่าใช้จ่ายได้โดยกรอก: `title` (required, 1–160 chars), `merchant` (optional, 0–120 chars), `amountMinor` (required, integer > 0), `currency` (ต้องตรงกับ `trip.currency`), `expenseDate` (required, `YYYY-MM-DD`), `category` (required, 1 ใน 6 หมวด: `food`, `transport`, `hotel`, `shopping`, `activity`, `other`), `paidBy` (required, active member default เป็นผู้ใช้ปัจจุบัน), `splitType` (`equal` | `custom`), `splits`, และ `note` (optional, 0–1000 chars) |
| **FR-18** | Equal Split & Live Preview | ค่าเริ่มต้นเลือกสมาชิกที่ active ทุกคนในทริป (อนุญาตให้เลือกบางคน หรือเลือกเฉพาะคนเดียวสำหรับค่าใช้จ่ายส่วนตัวได้) ระบบแสดง Preview ยอดต่อคนแบบเรียลไทม์ก่อนบันทึก และคำนวณเศษหน่วยย่อยตามกฎ deterministic (`BR-03`) |
| **FR-19** | Custom Split & Exact Validation | เมื่อเลือก `custom` ผู้ใช้กรอกจำนวนเงินของแต่ละสมาชิก ระบบแสดงยอดรวมที่กรอกเทียบกับยอดค่าใช้จ่ายและส่วนต่าง (ขาด/เกิน) แบบเรียลไทม์ ห้ามบันทึกหากผลรวมไม่เท่ากับ `amountMinor` พอดี (`BR-04`) |
| **FR-20** | Expense List, Search & Multi-Filter (Screen C) | แสดงรายการค่าใช้จ่ายเรียง `expenseDate DESC, createdAt DESC` เป็นค่าเริ่มต้น บนมือถือแสดงเป็น Scannable Card/List Row (สูง >= 76px) บนเดสก์ท็อปแสดงเป็น Semantic Table (`Date`, `Expense`, `Category`, `Paid by`, `Amount`, `Split`, `Receipt`, `Actions`) รองรับค้นหาด้วยข้อความ (`search`) และกรองพร้อมกันได้ทุกมิติ: `category`, `memberId`, `paidBy`, `dateFrom`/`dateTo` (พร้อม preset: ทั้งหมด, วันนี้, 7 วัน, กำหนดเอง), `receiptStatus` แสดง Active Filter Chips ที่ลบรายตัวได้และปุ่ม `ล้างทั้งหมด` |
| **FR-21** | Expense Detail & Edit | สมาชิกทุกคนเปิดดูรายละเอียดค่าใช้จ่ายพร้อม breakdown ของ split และรูปใบเสร็จได้; `owner` และ `editor` แก้ไขรายการเดิมด้วยฟอร์ม/validation เดียวกับการสร้าง และเมื่อบันทึกสำเร็จ KPI, Summary และ Settlement อัปเดตทันที |
| **FR-22** | Delete Expense | `owner` และ `editor` ลบค่าใช้จ่ายได้ผ่าน Confirmation Dialog ที่ระบุชื่อรายการและยอดเงิน เมื่อลบแล้วรายการและ `expense_splits` ถูกลบ ส่วนใบเสร็จที่แนบจะถูกถอดการเชื่อม (`expense_id = NULL`) เพื่อให้ยังตรวจดูหรือลบเองได้ในแท็บใบเสร็จ (`BR-11`) |

### 3.5 Receipt Upload & AI Draft Extraction
| ID | Requirement | รายละเอียดและเงื่อนไข |
|---|---|---|
| **FR-23** | Receipt Image Upload | ใน Screen D ผู้ใช้เลือก `ถ่ายใบเสร็จ` (`accept="image/*" capture="environment"`) หรือ `เลือกรูป` ระบบแสดง preview, ชื่อไฟล์ และขนาดไฟล์ก่อน/ระหว่างส่ง ฝั่งเซิร์ฟเวอร์ตรวจขนาด (<= 10 MiB), MIME และ magic bytes ของ JPEG/PNG/WebP เท่านั้น ปฏิเสธ SVG/ไฟล์อื่น และตั้งชื่อไฟล์ใหม่ด้วย UUID (`BR-14`) |
| **FR-24** | Pluggable AI Receipt Extraction | `POST /api/trips/:id/receipts/extract` บันทึกไฟล์ผ่าน `StorageAdapter`, สร้างแถว `receipts`, และส่งภาพให้ `ReceiptExtractor` (`openai` | `gemini` | `local`) คืน JSON โครงสร้างมาตรฐาน `ReceiptDraft` ที่มี `expenseDate`, `merchant`, `category`, `totalMinor`, `currency`, `items`, `confidence`, `needsReview: true`, `provider`, `status`, `warnings` หาก cloud provider ไม่มี key หรือล้มเหลว ระบบ fallback ไปยัง `local` อัตโนมัติพร้อมระบุ `status: "local_fallback"` |
| **FR-25** | AI Draft Review & Human Confirmation | UI นำค่าจาก `ReceiptDraft` เติมลงฟอร์ม Add Expense เดียวกัน ช่องที่ระบบเติมแสดง badge `AI` (หรือ `Local fallback`) และระดับความมั่นใจ (`สูง`/`ปานกลาง`/`ต่ำ` พร้อมข้อความ + icon), เลื่อน focus ไปยังช่องที่ความมั่นใจต่ำสุดก่อน, เมื่อผู้ใช้แก้ไขช่องใดให้เปลี่ยนป้ายเป็น `แก้ไขแล้ว` หาก OCR ล้มเหลวหรือได้ข้อมูลบางส่วน ระบบยังคงรูปไว้ใน Draft พร้อมปุ่ม `ลองอีกครั้ง` และ `กรอกเอง` โดยห้ามเขียนทับค่าที่ผู้ใช้แก้เองไปแล้ว |
| **FR-26** | Save Expense with Receipt | เมื่อผู้ใช้กด `บันทึกค่าใช้จ่าย` ระบบส่ง `receiptId` แนบไปกับ `POST /api/trips/:id/expenses` เพื่อผูก `receipts.expense_id = expense.id` ใน transaction เดียวกัน หากบันทึกไม่สำเร็จต้องคงข้อมูลฟอร์มและรูปภาพทั้งหมดไว้ให้ลองใหม่ได้ |
| **FR-27** | Receipts Tab & Re-Extract (Screen G) | แสดงใบเสร็จทั้งหมดในทริปแบบ Gallery (2 คอลัมน์บนมือถือ / 3–4 คอลัมน์บนเดสก์ท็อป) และ List/Table View แสดง preview, รายการที่ผูก, วันที่, ยอดเงิน, **AI Status badge** และ **Storage Status badge** แยกกันอย่างอิสระ คลิกเปิดดูภาพเต็มพร้อมขยาย/ย่อ, ดู raw AI extraction แบบพับ/ขยายได้, และสำหรับ `owner`/`editor` มีปุ่ม `อ่านใบเสร็จอีกครั้ง` (`re-extract`), `ลองซิงก์อีกครั้ง` (`retry-sync`) และ `ลบใบเสร็จ` |
| **FR-28** | Authenticated Receipt Image Delivery | รูปใบเสร็จทุกภาพต้องโหลดผ่าน `GET /api/trips/:id/receipts/:rid/image` ที่ตรวจ session และ membership ทุกครั้ง ห้ามวางไฟล์ใน `public/` หรือเปิด URL สาธารณะ |

### 3.6 Summary, Settlement, AI Insights & Export
| ID | Requirement | รายละเอียดและเงื่อนไข |
|---|---|---|
| **FR-29** | Summary Breakdown (Screen E) | รองรับเลือกช่วงวันที่ (`dateFrom`, `dateTo`, ค่าเริ่มต้นทั้งทริป) แสดง: (1) Category Summary Cards (ยอดรวม, จำนวนรายการ, สัดส่วน %), (2) Daily Spend Bar Chart พร้อมข้อความ/ตารางข้อมูลที่เข้าถึงได้ด้วยคีย์บอร์ด/Screen Reader, (3) Member Balance Table (`Member`, `Paid`, `Share`, `Balance` พร้อมป้าย `รับคืน`/`ต้องจ่าย`/`สมดุล`) รวมสมาชิกที่ถูกลบแต่ยังมีประวัติค่าใช้จ่ายโดยแสดงป้าย `(ออกแล้ว)` |
| **FR-30** | Minimum-Transfer Settlement | คำนวณคำแนะนำการโอนคืนแบบ Greedy (`BR-06`) แสดงเป็น Settlement Cards (`A จ่ายให้ B · ฿X`) พร้อมข้อความกำกับชัดว่าเป็น **"ข้อเสนอจากยอดสุทธิปัจจุบัน ไม่ใช่การโอนเงินจริง"** หากทุกคนยอดสุทธิเป็น 0 แสดงสถานะ `ตอนนี้ยอดสุทธิสมดุลแล้ว` |
| **FR-31** | Natural-Language Spending Insight | แสดง Insight Banner บนสุดของหน้า Summary 1–2 ประโยค (เช่น ยอดใช้จ่ายรวม/รายวัน, หมวดสูงสุด, ยอดค้างชำระ/รับคืนของผู้ใช้) โดยตัวเลขทั้งหมดคำนวณแบบ deterministic จาก DB ก่อน แล้วสร้างข้อความผ่าน Template (โหมด local) หรือให้ LLM เรียบเรียงเฉพาะข้อความจาก facts ที่ส่งให้เท่านั้น พร้อมป้าย `ข้อมูลคำนวณจากรายการที่บันทึก` |
| **FR-32** | Export Report — Direct Download | สมาชิกทุก role (`owner`, `editor`, `viewer`) ดาวน์โหลดรายงานเป็น `CSV` (UTF-8 + BOM สำหรับภาษาไทยบน Excel) หรือ `JSON` ได้ผ่าน `GET /api/trips/:id/exports/download` ครอบคลุมข้อมูลทริป ช่วงวันที่ รายการค่าใช้จ่าย สรุปยอดรายคน และคำแนะนำ Settlement |
| **FR-33** | Export Report — Save to Drive / Local Mirror | `owner` และ `editor` กดบันทึก Export ลงโฟลเดอร์ `Exports/` ของทริปผ่าน `POST /api/trips/:id/exports` ระบบบันทึกประวัติลงตาราง `exports` พร้อมคืนสถานะ (`Google Drive synced` หรือ `Local Drive Mirror`) และลิงก์ดาวน์โหลดสำรอง |

### 3.7 Google Drive & Local Storage Integration
| ID | Requirement | รายละเอียดและเงื่อนไข |
|---|---|---|
| **FR-34** | Per-Trip Storage Provisioning | เมื่อสร้างทริป ระบบเรียก `StorageAdapter.ensureTripFolder` หากตั้งค่า `STORAGE_PROVIDER=google_drive` พร้อม credentials ครบ จะสร้างโฟลเดอร์ทริปและโฟลเดอร์ย่อย `Receipts/`, `Exports/` บน Google Drive API v3 และเก็บ folder IDs ลง `trips` หากใช้ `local` (หรือ credentials ไม่ครบ) จะสร้าง `storage/drive/<tripId>/Receipts/` และ `Exports/` โดยบันทึก `storage_mode = 'local_fallback'` |
| **FR-35** | Independent Storage & AI Status Taxonomy | UI และ API แยกสถานะ AI (`pending`, `scanning`, `ai_extracted`, `needs_review`, `local_fallback`, `failed`) ออกจากสถานะ Storage (`synced`, `syncing`, `sync_failed`, `local_only`) อย่างชัดเจนและไม่นำมาปะปนกัน |
| **FR-36** | Storage Sync Retry | เมื่อใบเสร็จมีสถานะ `sync_failed` (หรือ `local_only` หลังจากตั้งค่า Google Drive ภายหลัง) `owner` และ `editor` กด `ลองซิงก์อีกครั้ง` ได้แบบ idempotent โดยไม่สร้างค่าใช้จ่ายซ้ำ และบันทึกเฉพาะข้อความ error ที่ปลอดภัย (ไม่เปิดเผย token/secret) |

---

## 4. Business Rules

| Rule ID | ชื่อกฎ | ข้อกำหนดที่ต้องบังคับใช้ |
|---|---|---|
| **BR-01** | Minor Units & Currency Exponent | เก็บและคำนวณยอดเงินทั้งหมดเป็น integer minor units เท่านั้น ห้ามใช้ floating-point arithmetic ในการบวก ลบ หาร หรือสรุปยอด โดยใช้ตาราง exponent ตามสกุลเงิน: `THB:2, USD:2, EUR:2, GBP:2, SGD:2, MYR:2, AUD:2, JPY:0, KRW:0, VND:0` |
| **BR-02** | Single Trip Currency & Lock | ใน MVP v1 ค่าใช้จ่ายทุกใบในทริปต้องมี `currency === trip.currency` เมื่อทริปมีค่าใช้จ่าย >= 1 รายการ ห้ามแก้ `trip.currency` หาก AI อ่านใบเสร็จได้สกุลเงินอื่น ให้แจ้งเตือนใน Draft และให้ผู้ใช้ยืนยันยอดเป็นสกุลเงินของทริปก่อนบันทึก |
| **BR-03** | Equal Split Remainder Rule | สำหรับ `amountMinor > 0` และสมาชิกที่ร่วมหาร `n >= 1` คน: เรียง `userId` ตามลำดับ lexicographical ASC (`a.localeCompare(b, 'en')` หรือ ASCII code point), คำนวณ `base = Math.floor(amountMinor / n)`, `rem = amountMinor % n`; สมาชิก `rem` คนแรกได้รับ `base + 1`, ที่เหลือได้รับ `base`; ยืนยัน `Σ shareMinor === amountMinor` |
| **BR-04** | Custom Split Exact Sum | ในโหมด `custom` ต้องมีสมาชิกอย่างน้อย 1 คน, ห้ามมี `userId` ซ้ำ, ทุก `shareMinor` เป็น integer `>= 0`, และ `Σ shareMinor === amountMinor` พอดี (ต้องมีอย่างน้อย 1 คนที่ `shareMinor > 0`) มิฉะนั้นคืน `422 VALIDATION_ERROR` |
| **BR-05** | Net Balance & Zero-Sum Invariant | สำหรับสมาชิก `u` ทุกคนที่มีประวัติในทริป (รวมผู้ที่ออกไปแล้ว): `Paid[u] = Σ(amount_minor where paid_by = u)`, `Share[u] = Σ(share_minor where user_id = u)`, `Net[u] = Paid[u] - Share[u]`; ค่า `Net > 0` = ต้องรับคืน, `Net < 0` = ต้องจ่ายคืน; ระบบต้องตรวจ `Σ Net[u] === 0` ทุกครั้งก่อนคืน Summary หากผิดพลาดให้ fail ด้วย `500 INVARIANT_VIOLATION` |
| **BR-06** | Greedy Minimum-Transfer Settlement | แยกกลุ่ม `debtors` (`Net < 0`, `debt = -Net`) และ `creditors` (`Net > 0`, `credit = Net`) เรียงแต่ละกลุ่มตามยอดมากไปน้อย (`DESC`) และ tie-break ด้วย `userId ASC`; จับคู่หัวแถวทั้งสอง โอน `amt = min(debt, credit)` หักยอดแล้วเลื่อนหัวแถวที่เหลือ 0 ทำซ้ำจนหมด ได้จำนวนโอน `<= k - 1` (เมื่อ `k` คือจำนวนคนยอดไม่เป็น 0) และผลลัพธ์ deterministic 100% |
| **BR-07** | Dashboard KPI Definitions | `Total Spend` = ผลรวม `amount_minor` ทุก expense ในทริป; `My Share` = ผลรวม `share_minor` ของผู้ใช้ปัจจุบัน; `Paid by Me` = ผลรวม `amount_minor` ที่ `paid_by = currentUser`; `Shared Spend` = ผลรวม `amount_minor` ของ expense ที่มีผู้รับผิดชอบ (`share_minor > 0`) มากกว่า 1 คน; `Remaining Budget` = `budget_minor - Total Spend` (คืน `null` เมื่อไม่ตั้งงบ ห้ามแสดง `0` แทนการไม่ตั้งงบ) |
| **BR-08** | Date & Numeric Validation | `startDate` และ `endDate` ต้องเป็นวันที่ปฏิทินจริงรูปแบบ `YYYY-MM-DD` และ `endDate >= startDate`; `expenseDate` ต้องเป็นวันที่จริงรูปแบบ `YYYY-MM-DD`; `amountMinor` ต้องเป็นจำนวนเต็มบวก (`1` ถึง `999_999_999_99`); `budgetMinor` ถ้ามีต้องเป็นจำนวนเต็ม `>= 0` |
| **BR-09** | RBAC & Last-Owner Protection | ตรวจ membership (`left_at IS NULL`) และ role บนเซิร์ฟเวอร์ทุกคำขอ ห้าม `owner` เปลี่ยน role หรือลบตัวเองใน MVP v1 เพื่อให้ทุกทริปมีเจ้าของอย่างน้อย 1 คนเสมอ |
| **BR-10** | Member Removal Retention | การลบสมาชิกใช้ soft-remove (`left_at`) รายการค่าใช้จ่ายเดิมและ `expense_splits` ของสมาชิกคนนั้นยังคงอยู่ใน DB และยังคงถูกคำนวณใน Summary/Settlement เพื่อไม่ให้ยอดรวมหรือ `Σ Net = 0` เพี้ยน แต่ผู้ใช้ที่ถูกลบจะเสียสิทธิ์เข้าถึงทริปทันทีและไม่ปรากฏในตัวเลือกผู้จ่าย/ผู้หารของรายการใหม่ |
| **BR-11** | Expense Delete & Receipt Retention | การลบ expense ลบแถว `expenses` และ `expense_splits` (CASCADE) ส่วนแถว `receipts` ที่ผูกอยู่ให้ตั้ง `expense_id = NULL` เพื่อรักษาหลักฐานใบเสร็จไว้ในแท็บใบเสร็จจนกว่าผู้ใช้จะลบใบเสร็จเอง |
| **BR-12** | AI Human-in-the-Loop | `ReceiptExtractor` ต้องคืน `needsReview: true` เสมอ ห้ามสร้างแถว `expenses` อัตโนมัติจากการอัปโหลดใบเสร็จ และห้ามใช้ LLM คำนวณยอดรวม/ยอดหาร/Settlement |
| **BR-13** | Local AI Fallback Honesty | โหมด `local` ต้องทำงานได้ 100% แบบ offline โดยไม่ดาวน์โหลดโมเดลจากเน็ต อ่านเฉพาะ filename/metadata hints และ merchant/category dictionary แบบ deterministic; ช่องที่อ่านไม่ได้ต้องคืน `null` พร้อม confidence ต่ำ/ว่าง ห้ามสร้างยอดเงินหรือชื่อร้านมั่ว และต้องติดป้าย `Local fallback` เสมอ |
| **BR-14** | File Upload Security | รับเฉพาะ `image/jpeg`, `image/png`, `image/webp` ขนาดไม่เกิน `MAX_UPLOAD_BYTES` (default 10 MiB = `10_485_760` bytes) ต้องตรวจ magic bytes จริงของไฟล์ ปฏิเสธ SVG/HTML/สคริปต์ทุกชนิด ตั้งชื่อไฟล์เก็บใหม่เป็น `<uuid>.<ext>` ที่ derive จากชนิดไฟล์ที่ตรวจแล้ว ห้ามนำชื่อไฟล์เดิมมาต่อ path และเสิร์ฟไฟล์ผ่าน authenticated API เท่านั้น |
| **BR-15** | Invite Lifecycle & Abuse Guard | รหัสเชิญมีอายุจำกัด (`expires_at`), จำกัดจำนวนครั้ง (`max_uses`), ยกเลิกได้ (`revoked_at`), ผูก `target_email` ได้ (หากระบุไว้ อีเมลผู้ redeem ต้องตรงแบบ case-insensitive), และจำกัดอัตราการเรียก preview/redeem เพื่อกันการเดาสุ่ม |
| **BR-16** | Storage & AI Status Independence | ความสำเร็จหรือล้มเหลวของ AI extraction ไม่เปลี่ยน `sync_status` ของ Storage และในทางกลับกัน การ sync Google Drive ล้มเหลวไม่ทำให้ expense หรือ AI draft สูญหาย |

---

## 5. Non-Functional Requirements

| ID | หมวด | ข้อกำหนดที่วัดผลได้ |
|---|---|---|
| **NFR-01** | Mobile-First Responsiveness | ทุกหน้าจอ (Screen 0, A–G) ต้องแสดงผลได้สมบูรณ์ที่ `375×812` (Mobile) และ `1280×800` (Desktop) โดยไม่มี horizontal page overflow (`scrollWidth <= clientWidth`), ปุ่มและ interactive target บนมือถือขนาดขั้นต่ำ `44×44px` |
| **NFR-02** | Zero-Config Local Startup | สามารถรันแอปได้ทันทีบน macOS / Linux ที่มี Node v26.8.1 โดยไม่ต้องมี third-party API keys (`npm install && npm run build && npm run start` หรือ `npm run dev`) ระบบ auto-initialize SQLite DB (`data/trip-slip-keeper.sqlite`) และ local storage (`storage/drive/`) อัตโนมัติ |
| **NFR-03** | Security — Auth & Sessions | Password hash ด้วย `node:crypto.scrypt` + random salt >= 16 bytes + `timingSafeEqual`; Session cookie `tsk_session` (`HttpOnly; SameSite=Lax; Path=/`, เปิด `Secure` เมื่อ `NODE_ENV === 'production'` หรือ `COOKIE_SECURE === 'true'`), เก็บเฉพาะ SHA-256 hash ใน DB; ตรวจ `Origin`/`Referer` บน state-changing API requests; ไม่ log รหัสผ่าน, cookie, API keys หรือไฟล์รูป |
| **NFR-04** | Security — Input & Injection | Validate request body/query/params ทุก endpoint ด้วย Zod; ใช้ parameterized prepared statements ใน `node:sqlite` ทุก query (ห้าม string-concatenate SQL); Escape/sanitize ค่าใน CSV export เพื่อป้องกัน CSV formula injection (`=`, `+`, `-`, `@` นำหน้าเซลล์ข้อความให้ prefix ด้วย `'` หรือ quote อย่างปลอดภัย) |
| **NFR-05** | Accessibility (WCAG 2.2 AA) | Contrast ข้อความปกติ >= 4.5:1, ข้อความใหญ่/ขอบ control >= 3:1; ห้ามสื่อสถานะด้วยสีอย่างเดียว (ต้องมี icon + text); ทุก input มี `<label>` และ `aria-describedby`/`aria-invalid` เมื่อมี error; Dialog มี focus trap และปิดด้วย `Escape`; ตารางใช้ semantic `<table>`/`<thead>`/`<th scope>`; กราฟมี text/table equivalent; รองรับ `prefers-reduced-motion` |
| **NFR-06** | Thai/English Typography | ใช้ `tabular-nums` กับตัวเลขการเงินทุกจุด, `line-height >= 1.45` สำหรับข้อความภาษาไทย, ไม่ตัดสระ/วรรณยุกต์ และรองรับการขยายหน้าจอ 200% โดยไม่ซ้อนทับ |
| **NFR-07** | Performance & Determinism | API ทั่วไป (CRUD, Summary, Local AI extraction) ตอบสนอง `< 300ms` บน local SQLite (WAL mode) สำหรับทริปขนาด <= 500 รายการ; Local AI fallback ต้องไม่มี network call และให้ผล deterministic |
| **NFR-08** | Observability & Error Safety | ทุก API error ใช้ Standard Error Envelope (`{ error: { code, message, details? } }`) ห้ามคืน stack trace, SQL query หรือ internal filesystem path ออกไปหา client |
| **NFR-09** | Portability & Clean Boundaries | แยก `Repository`, `Service`, `AI Provider`, และ `Storage Adapter` ชัดเจน ทำให้สลับ `AI_PROVIDER` (`local`/`openai`/`gemini`) หรือ `STORAGE_PROVIDER` (`local`/`google_drive`) ได้ผ่าน `.env` โดยไม่ต้องแก้โค้ดธุรกิจ |
| **NFR-10** | Repository Hygiene | ห้าม commit `.env`, SQLite runtime files (`data/*.sqlite*`), local uploaded files (`storage/`), `node_modules/`, `.next/`; จัดเตรียม `.env.example` ที่ครบทุกตัวแปร |

---

## 6. Requirement Traceability & Acceptance Criteria (QA Checklist)

QA Engineer ใช้ตารางนี้ตรวจรับงานใน Phase 4 โดยตรง (ทุกข้อต้อง PASS):

| AC ID | Traces To | Screen / API | Acceptance Criteria (เงื่อนไขการผ่าน) |
|---|---|---|---|
| **AC-01** | FR-01, FR-02, FR-03, NFR-03 | Screen 0, `/api/auth/*` | สมัครผู้ใช้ใหม่สำเร็จได้ cookie `tsk_session` (`HttpOnly`, `SameSite=Lax`, ไม่มี `Secure` บน `http://localhost:3000`); ล็อกอินรหัสผิดคืน `401` ข้อความทั่วไปไม่เปิดเผยว่ามีอีเมลหรือไม่; ล็อกเอาต์แล้วเรียก `/api/auth/me` คืน `401` |
| **AC-02** | FR-06, FR-07, FR-09, FR-10, BR-02, BR-08 | Screen A, B, `/api/trips/*` | สร้างทริปสำเร็จพร้อม auto-folder และ initial invite; กรอก `endDate < startDate` ถูกปฏิเสธด้วย `422`; แก้ไขสกุลเงินหลังมี expense แล้วถูกปฏิเสธด้วย `409`; ลบทริปแล้วข้อมูลทริปและรายการลูกหายหมด |
| **AC-03** | FR-11–FR-16, BR-09, BR-10, BR-15 | Screen F, `/api/trips/:id/members`, `/api/invites/*` | Owner สร้าง Invite Code (editor/viewer) ได้; ผู้ใช้อีกคน preview เห็นชื่อทริป/role และ redeem เข้าทริปสำเร็จ; โค้ดหมดอายุ/ถูกยกเลิก/ผิดอีเมลถูกปฏิเสธด้วย `422`; Owner เปลี่ยน role และ remove สมาชิกได้ โดยยอดประวัติเดิมของสมาชิกที่ออกยังคงอยู่ใน Summary และ `Σ Net = 0`; Owner ลบ/ลดสิทธิ์ตัวเองไม่ได้ (`422`/`403`) |
| **AC-04** | FR-08, FR-17–FR-22, BR-09 | Screen B, C, D, F, G | ทดสอบ 3 บัญชีในทริปเดียวกัน (`owner`, `editor`, `viewer`): `viewer` ไม่เห็นปุ่มเพิ่ม/แก้/ลบ/เชิญ และหากยิง API `POST/PATCH/DELETE` โดยตรงได้ `403 FORBIDDEN`; `editor` เพิ่ม/แก้/ลบ expense และอัปโหลดใบเสร็จได้ แต่แก้/ลบทริปหรือจัดการสมาชิกได้ `403` |
| **AC-05** | FR-17, FR-18, FR-19, BR-01, BR-03, BR-04 | Screen D, `/api/trips/:id/expenses` | Equal split ยอด `10000` (฿100.00) หาร 3 คน ได้ `3334, 3333, 3333` ตามลำดับ `userId ASC` ผลรวมเท่ากับ `10000` เป๊ะ; Custom split ที่ผลรวมไม่เท่ากับ `amountMinor` ถูกปฏิเสธทั้งบน UI และ API (`422`); Self-only split (`n=1`) บันทึกได้และไม่นับรวมใน `Shared Spend` |
| **AC-06** | FR-20, FR-21, FR-22, BR-11 | Screen C, `/api/trips/:id/expenses` | ค้นหาด้วยข้อความและกรองรวมหลายเงื่อนไข (`category` + `paidBy` + `dateFrom/To` + `receiptStatus`) แสดงผลตรงและล้างตัวกรองได้; แก้ไข/ลบค่าใช้จ่ายแล้ว KPI และ Summary เปลี่ยนทันที; ลบค่าใช้จ่ายที่แนบใบเสร็จแล้วใบเสร็จยังคงอยู่ในแท็บ Receipts แบบ `unlinked` |
| **AC-07** | FR-23–FR-28, BR-12, BR-13, BR-14 | Screen D, G, `/api/trips/:id/receipts/*` | อัปโหลดรูปใบเสร็จ PNG/JPEG (เช่น `2026-11-20_starbucks_185.50_THB.png`) ในโหมด `AI_PROVIDER=local` ทำงานออฟไลน์ได้เร็ว คืน `status="local_fallback"`, `needsReview=true` และไม่สร้าง expense อัตโนมัติ; ผู้ใช้แก้ไข Draft และกด Save ผูก `receiptId` สำเร็จ; อัปโหลดไฟล์ SVG หรือไฟล์ > 10 MiB ถูกปฏิเสธ (`415`/`413`); รูปใบเสร็จโหลดผ่าน `/image` ได้เฉพาะสมาชิก (non-member ได้ `403`) |
| **AC-08** | FR-29, FR-30, FR-31, BR-05, BR-06, BR-07 | Screen B, E, `/api/trips/:id/summary` | ทดสอบชุดค่าใช้จ่ายหลายรายการและหลายคน: ตรวจ `Total Spend`, `My Share`, `Paid by Me`, `Shared Spend`, `Remaining Budget` (และกรณีไม่ตั้งงบแสดง `null`/ไม่แสดง `0`), ตรวจ `Paid - Share = Net`, `Σ Net = 0`, และผล Settlement โอนน้อยครั้งที่สุดที่หักล้างยอดสุทธิทุกคนเหลือ 0 พอดี พร้อมข้อความ AI/Template Insight ที่ตัวเลขตรงกับตาราง 100% |
| **AC-09** | FR-32, FR-33, FR-34–FR-36, BR-16, NFR-04 | Screen E, G, `/api/trips/:id/exports*` | Viewer ดาวน์โหลด CSV (มี UTF-8 BOM และป้องกัน formula injection) และ JSON สำเร็จ แต่ยิง `POST /exports` ลง Drive ได้ `403`; Owner/Editor บันทึก Export ลง Local Drive Mirror (`storage/drive/<tripId>/Exports/`) สำเร็จพร้อมแสดงสถานะ `Local fallback` ชัดเจน; สถานะ AI และ Storage แสดงแยกกันอย่างอิสระ และ `retry-sync` ทำงานซ้ำได้โดยไม่สร้างรายการซ้ำ |
| **AC-10** | NFR-01, NFR-02, NFR-05, NFR-06, NFR-10 | ทุกหน้าจอ, Build & Tests | `npm run typecheck`, `npm run test`, `npm run build` ผ่านทั้งหมดโดยไม่มี error; ตรวจ viewport `375px` และ `1280px` ไม่มี horizontal overflow; ปุ่มมือถือ >= 44px; Keyboard focus, labels และข้อความไทย/อังกฤษอ่านชัดไม่ล้น |
