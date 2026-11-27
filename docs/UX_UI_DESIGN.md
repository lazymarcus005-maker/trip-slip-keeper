# Trip Slip Keeper — UX/UI Design Specification

เอกสารนี้เป็นสเปกสำหรับสร้าง responsive web app ด้วย React + Tailwind CSS โดยกำหนด interaction, information architecture, layout, tokens, states และ responsive behavior ให้ implement ได้โดยไม่ต้องเดา

## 1. Product UX Goals

- จดค่าใช้จ่ายได้ทันทีขณะเดินทาง ใช้งานด้วยมือเดียวบนจอ 375px เป็นหลัก
- งานหลักมีเส้นทางสั้น: เปิดทริป → เพิ่มค่าใช้จ่าย → ถ่าย/เลือกรูป → ตรวจ draft ที่ AI อ่าน → Save
- AI เป็นผู้ช่วยกรอกข้อมูล ผู้ใช้ยืนยันข้อมูลทุกครั้งก่อนสร้างรายการจริง
- แสดงตัวเลขการเงินพร้อม label, สกุลเงิน และบริบทเสมอ แยก “จ่ายไป” กับ “ส่วนที่รับผิดชอบ” อย่างชัดเจน
- สถานะไฟล์และการ sync ต้องมองเห็นได้ ทั้ง Google Drive และ local fallback
- ใช้ card เพื่อสแกนภาพรวม และ table เพื่อเปรียบเทียบ/ตรวจรายละเอียด
- เคารพ RBAC ทั้งใน UI และ API: owner, editor แก้ไขได้ตามกติกา; viewer อ่านอย่างเดียว

### UX principles

1. **Primary action เด่นหนึ่งอย่างต่อบริบท** — ใน Trip Dashboard ใช้ `+ เพิ่มค่าใช้จ่าย` เป็น CTA หลักแบบ sticky บนมือถือ
2. **Progressive disclosure** — ซ่อน custom split, รายละเอียด AI ดิบ และตัวเลือกขั้นสูงไว้จนผู้ใช้ต้องการ
3. **Review before commit** — การ OCR เติม draft เท่านั้น; ผู้ใช้แก้ได้ก่อน Save และเห็น field ที่ระบบเดา
4. **ไม่เสียข้อมูลเมื่อผิดพลาด** — รักษา draft เมื่อ OCR, upload หรือ sync ล้มเหลว; ให้ retry เฉพาะขั้นที่ล้ม
5. **ตัวเลขตรวจสอบได้** — แสดงยอดรวมและยอดต่อคน พร้อมสูตร/รายละเอียดเมื่อกดขยาย
6. **สถานะเป็นข้อความ ไม่พึ่งสีอย่างเดียว** — badge มี icon และ label เช่น “Drive synced”
7. **แตะง่ายและตอบสนองเร็ว** — interactive target อย่างน้อย 44×44px; ใช้ skeleton และ optimistic feedback เฉพาะงานที่ย้อนกลับได้

## 2. Information Architecture

```text
Authentication
├── Login
└── Register

Home / Trips
├── Create Trip
├── Join Trip (invite code)
└── Trip
    ├── Expenses
    │   ├── Filter / Search
    │   ├── Add Expense (manual or receipt)
    │   └── Edit Expense / Expense Detail
    ├── Summary & Settlement
    ├── Members & Roles
    └── Receipts & Drive status
```

### Global navigation

- Signed out: brand mark, Login/Register form.
- Signed in: `Trips` link, user menu (profile/email, logout). บนมือถือเป็น top bar และ back navigation ตาม context; ไม่ใช้ hamburger สำหรับ action หลัก
- ในทริป: breadcrumb/back link `ทริปทั้งหมด` → ชื่อทริป; tabs `ค่าใช้จ่าย`, `สรุป`, `สมาชิก`, `ใบเสร็จ`
- ทุกหน้าของทริปคงชื่อทริปและสกุลเงินที่ active ไว้ให้เห็น

## 3. User Journeys

### 3.1 Login / Register

1. เปิดหน้า Login; กรอก email และ password หรือเลือกไป Register
2. Validation อยู่ใกล้ field; submit แล้วแสดง loading ที่ปุ่ม
3. Login สำเร็จ → Home / Trip List; error credentials แสดงข้อความทั่วไปโดยไม่เปิดเผยว่า email มีบัญชีหรือไม่
4. Register: name, email, password, confirm password; ผ่าน validation แล้วสร้างบัญชีและเข้าสู่ Home

### 3.2 Create Trip / Join Trip

- **Create:** กด `สร้างทริป` → กรอกชื่อ, destination, start/end date, currency และ budget (optional) → `สร้างทริป` → เปิด Trip Dashboard / Members พร้อม invite code
- **Join:** กด `เข้าร่วมทริป` → กรอก invite code → ตรวจ preview ชื่อ/ปลายทาง/วันที่และ role ที่จะได้รับ → `เข้าร่วมทริป` → เปิด Trip Dashboard
- Validation: end date ต้องไม่น้อยกว่า start date; currency จำเป็น; code ไม่ถูกต้อง/หมดอายุให้ข้อความแก้ไขได้

### 3.3 Add Expense — Manual

1. กด sticky `+ เพิ่มค่าใช้จ่าย` → เปิด full-screen sheet/page บนมือถือ หรือ dialog กว้างบน desktop
2. เลือก tab `กรอกเอง` (ค่าเริ่มต้นเมื่อไม่มีรูป)
3. กรอก title, amount, currency, date, category, paid by; split type เริ่มต้น Equal
4. แสดง preview ของ split ต่อคนและยอดรวม; ตรวจ validation
5. กด `บันทึกค่าใช้จ่าย` → ปิด sheet, แสดง toast และเพิ่มรายการด้านบนของ list

### 3.4 Add Expense — AI Receipt

1. CTA → `ถ่ายใบเสร็จ` / `เลือกรูป` (มือถือใช้ camera capture ได้) หรือเลือก `กรอกเอง`
2. หลังเลือกภาพ แสดง preview, file name/size และปุ่ม `เปลี่ยนรูป`; ผู้ใช้กด `อ่านใบเสร็จ` หรือระบบเริ่มอัตโนมัติพร้อมปุ่มยกเลิก
3. แสดง scanning state และข้อความสถานะตาม provider (`กำลังอ่านใบเสร็จ…`); ห้ามล็อกทั้งหน้า
4. เติม AI draft ในฟอร์มเดียวกัน: ร้าน/ชื่อ, วันที่, ยอด, สกุลเงิน, category; field ที่ AI เติมมี badge `AI` และ confidence ระดับ `สูง/ปานกลาง/ต่ำ` เป็น text + icon
5. Focus แรกไปยัง field ที่ confidence ต่ำสุด (ถ้ามี) เพื่อให้ผู้ใช้ตรวจ; ทุก field แก้ไขได้ทันที
6. เลือก paid by และ split (Equal/Custom); preview ยอดส่วนแบ่งและตรวจผลรวม
7. `บันทึกค่าใช้จ่าย` สร้าง expense และเก็บ receipt metadata; Drive upload ทำงานต่อได้โดยไม่ขวางการบันทึก พร้อม badge `กำลัง sync`
8. เมื่อ OCR ล้มเหลว ให้เก็บรูปไว้ใน draft, แสดง `อ่านไม่สำเร็จ` และปุ่ม `ลองอีกครั้ง` / `กรอกเอง`; เมื่อไม่มี API key ให้ระบุ `Local fallback` อย่างชัดเจน

**ความหมายของยอดใน dashboard:** `Total Spend` คือยอดค่าใช้จ่ายทั้งหมดในทริป, `My Share` คือส่วนที่ผู้ใช้รับผิดชอบจากรายการ split, `My Spend` ใช้เป็น alias ของ My Share ได้เฉพาะเมื่อ UI ระบุชัด; แนะนำ label `ส่วนของฉัน (My share)`. `Paid by Me` คือยอดที่ผู้ใช้จ่ายจริง ไม่ใช่ยอดที่รับผิดชอบ

### 3.5 Filter & Review Expenses

1. เปิด Expenses tab; เห็นรายการเรียงวันที่ล่าสุดก่อน
2. ใช้ search หรือ filter category/member/date/paid by/receipt status; active filter แสดงเป็น removable chips และมี `ล้างทั้งหมด`
3. เปลี่ยน filter แล้วอัปเดต list และ count; empty result แสดงวิธีล้าง filter
4. เปิด row/card เพื่อดูรายละเอียดและใบเสร็จ; Edit/Delete แสดงเฉพาะ role ที่อนุญาต

### 3.6 View Summary, Settlement & Export

1. เปิด Summary; เลือกช่วงวันที่ (ค่าเริ่มต้นทั้งทริป)
2. อ่าน insight, category breakdown, daily spend และ member balances
3. ขยาย settlement card เพื่อดูผู้จ่าย/ผู้รับและจำนวนเงิน; ระบุว่าเป็นข้อเสนอคำนวณจากยอดสุทธิ ไม่ใช่ธุรกรรมที่โอนแล้ว
4. `Export report` เปิด menu: `ดาวน์โหลด CSV`, `บันทึกไป Google Drive`; แสดงสถานะ success/error และ Drive/local destination

### 3.7 Manage Members / Roles

1. เปิด Members tab → ดูสมาชิกและ role
2. Owner ใช้ invite code/email form, copy code, เปลี่ยน role หรือ remove member ผ่าน confirmation dialog ที่ระบุผลกระทบ
3. Editor/viewer เห็นรายการและ invite code ตาม policy ที่ระบบอนุญาต แต่ไม่มี controls จัดการ role/remove
4. Member ที่ถูก remove หายจาก active trip roster; ค่าใช้จ่ายเดิมคงอยู่และแสดงชื่อเดิม

### 3.8 View Receipts & Drive Sync

1. เปิด Receipts tab; เห็น preview, expense/date, AI status, storage status
2. เลือกใบเสร็จเพื่อดูภาพเต็มและ raw extraction ที่พับ/ขยายได้
3. Drive status แยก `Google Drive · synced`, `กำลัง sync`, `sync failed`, `Local fallback`; กรณี failure มี retry (ตาม role) และรายละเอียด error ที่ไม่เปิดเผยข้อมูลลับ

## 4. Design System

### 4.1 Color tokens (Tailwind-ready)

โทนพื้นผิว neutral อ่านสบาย ใช้ deep teal เป็น brand; ค่า foreground ตั้งใจให้ contrast สูงบนพื้นหลัก ใช้ semantic text/icon ร่วมกับสีเสมอ

| Token | Hex | ใช้กับ |
|---|---:|---|
| `canvas` | `#F7F9FA` | พื้นหลังแอป |
| `surface` | `#FFFFFF` | card, modal, input |
| `surface-subtle` | `#EFF3F4` | hover, secondary panel |
| `border` | `#D7E0E2` | เส้นแบ่งและขอบ input |
| `text` | `#172B2F` | ข้อความหลัก |
| `text-muted` | `#52666B` | helper, metadata |
| `text-disabled` | `#718186` | disabled text (ตรวจ contrast ตามพื้น) |
| `brand` | `#0B625B` | primary button, active tab, links |
| `brand-hover` | `#084C47` | hover/pressed |
| `brand-soft` | `#DDF3EF` | selected/brand tint |
| `paid` | `#1D4ED8` | Paid/จ่ายแล้ว (blue) |
| `owed` | `#A16207` | Owed/ค้างชำระ (amber) |
| `positive` | `#166534` | positive balance/success |
| `negative` | `#B42318` | negative balance/error |
| `ai` | `#6D28D9` | AI-extracted indicator |
| `drive-synced` | `#166534` | Google Drive synced |
| `local-fallback` | `#475569` | local storage/fallback |
| `warning` | `#854D0E` | warning/attention |
| `danger` | `#B42318` | destructive action |

Semantic backgrounds: `paid-bg #E8F0FF`, `owed-bg #FFF4D6`, `positive-bg #EAF6ED`, `negative-bg #FDECEC`, `ai-bg #F1EAFE`, `synced-bg #EAF6ED`, `local-bg #EEF1F4`, `warning-bg #FFF6E5`, `danger-bg #FDECEC`.

ตัวอย่าง Tailwind extension:

```js
// tailwind.config.ts — map to CSS variables so themes can change centrally
theme: {
  extend: {
    colors: {
      canvas: "var(--color-canvas)", surface: "var(--color-surface)",
      "surface-subtle": "var(--color-surface-subtle)", border: "var(--color-border)",
      text: "var(--color-text)", muted: "var(--color-text-muted)",
      brand: { DEFAULT: "var(--color-brand)", hover: "var(--color-brand-hover)", soft: "var(--color-brand-soft)" },
      paid: "var(--color-paid)", owed: "var(--color-owed)", positive: "var(--color-positive)",
      negative: "var(--color-negative)", ai: "var(--color-ai)", synced: "var(--color-drive-synced)",
      fallback: "var(--color-local-fallback)", warning: "var(--color-warning)", danger: "var(--color-danger)",
    },
    borderRadius: { card: "12px", control: "8px", pill: "9999px" },
    boxShadow: { card: "0 1px 3px rgb(23 43 47 / 8%)", popover: "0 12px 32px rgb(23 43 47 / 16%)" },
  },
}
```

ค่าทั้งหมดควรประกาศเป็น CSS custom properties ที่ `:root`; ใช้ semantic tokens แทน hex ใน component. ตรวจ WCAG AA จริงด้วย contrast checker ก่อน release โดยเฉพาะสีสถานะและ disabled state; ห้ามใช้สีอย่างเดียวแยก Paid/Owed/AI/Drive

### 4.2 Typography

- Font stack: `"Inter", "Noto Sans Thai", "Tahoma", system-ui, sans-serif`; โหลด Noto Sans Thai หาก bundle มีฟอนต์ มิฉะนั้นใช้ system fallback
- Body 14px/20px desktop; 15px/22px บนมือถือสำหรับเนื้อหาทั่วไป; ใช้ tabular numerals สำหรับยอดเงิน (`font-variant-numeric: tabular-nums`)
- Scale: `xs 12/16`, `sm 14/20`, `base 16/24`, `lg 18/28`, `xl 20/28`, `2xl 24/32`, `3xl 30/36`
- Page title: 24px/32 semibold; card title 16px/24 semibold; monetary KPI 24–30px semibold; helper 12–14px
- ภาษาไทยใช้ line-height อย่างน้อย 1.45; หลีกเลี่ยงการบังคับตัดคำหรือใช้ uppercase กับข้อความไทย

### 4.3 Spacing, shape, elevation

- Spacing scale (px): `1=4`, `2=8`, `3=12`, `4=16`, `5=20`, `6=24`, `8=32`, `10=40`, `12=48`, `16=64`
- Content max width: `1200px`; desktop page padding `32px`, tablet `24px`, mobile `16px`
- Card padding: 20px desktop / 16px mobile; card gap 16px mobile / 20px desktop
- Radius: control 8px, card 12px, dialog 16px, pill 9999px
- Elevation: card 0 1px 3px rgba(23,43,47,.08); sticky action 0 -4px 16px rgba(23,43,47,.08); dialog 0 12px 32px rgba(23,43,47,.16)
- Touch target: min 44×44px; icon button visible glyph 20–24px; hit area 44px; inline links underlined or visibly distinct
- Motion: 150–200ms ease-out for hover/expand; honor `prefers-reduced-motion`; never rely on animation to convey status

### 4.4 Icon and category badge system

ใช้ icon set เดียวกันทั้งแอป (แนะนำ Lucide); size 20px ใน controls, 16px ใน badge; icon ตกแต่งใส่ `aria-hidden=true`, icon-only action ต้องมี accessible name

| Category | Icon | Badge style |
|---|---|---|
| Food | `Utensils` | coral tint `#FFF0EA` / text `#9A3412` |
| Transport | `CarFront` | blue tint `#E8F0FF` / text `#1E40AF` |
| Hotel | `BedDouble` | violet tint `#F1EAFE` / text `#5B21B6` |
| Shopping | `ShoppingBag` | pink tint `#FCE7F3` / text `#9D174D` |
| Activity | `Ticket` | teal tint `#DDF3EF` / text `#115E59` |
| Other | `Shapes` | gray tint `#EEF1F4` / text `#334155` |

Category badge height 24px, padding 8px, radius pill, icon 14px + 4px gap + 12px label. Category names localized Thai; preserve category identity in text and icon.

### 4.5 Shared component contracts

- **Button:** variants `primary`, `secondary`, `ghost`, `danger`, `link`; sizes `sm 36px`, `md 44px`, `lg 48px`; include loading/disabled state and stable width while loading.
- **StatusBadge:** props `{kind: paid|owed|positive|negative|ai|synced|syncing|syncFailed|local|pending|failed, label, icon?}`. Label required; `aria-label` repeats full state if icon-only.
- **Money:** props `{minorUnits, currency, locale}`; format with `Intl.NumberFormat`, keep currency code when trip currency may be unclear; never imply conversion.
- **AvatarStack:** show up to 3 avatars then `+N`, accessible text lists member names.
- **FilterChip:** selected state, 44px minimum target, clear action.
- **ConfirmDialog:** title, consequence statement, cancel and explicit destructive action; focus trap, Escape cancel.
- **Toast:** status text + optional undo; do not use for errors that require user action.

## 5. Responsive Layout Rules

Breakpoints: mobile `<640px`; tablet `640–1023px`; desktop `>=1024px`. Primary design viewport mobile 375×812; desktop 1280×800. Desktop container max 1200px centered; at 1280px content area ~1216px after 32px gutters.

- Mobile: one-column; app header 56px; content padding 16px; page bottom padding accounts for sticky CTA + safe area; tabs horizontally scroll if needed but all four fit at 375px using compact labels.
- Desktop: top header 64px; content 24–32px gutters; summary cards use 4-column grid; tables visible; add/edit opens 640px dialog (max 90vw, max-height 90vh) with scrollable body.
- At tablet, summary grid 2 columns; tables may become compact rows; no horizontal page overflow.
- Use `env(safe-area-inset-bottom)` for sticky mobile CTA; sticky controls must not cover last list item.

## 6. Screen Specifications

### Screen 0 — Login / Register

**Purpose:** เข้าถึงระบบเร็วและไม่รบกวนผู้ใช้ด้วย marketing content

**Mobile 375px:** full-height canvas; brand mark/title centered near top, form card starts at 112px, horizontal margin 16px, width 343px. Fields stack; email/password 48px height; primary button full width 48px. Linkสลับ Login/Register อยู่ใต้ปุ่ม. Optional demo quick-info เป็น neutral callout “เริ่มทดลองด้วยบัญชีตัวอย่าง” และปุ่ม demo แยกชัด (แสดงเฉพาะเมื่อ seed/demo mode เปิด).

**Desktop 1280px:** split layout: left brand/info panel 42% width, right centered form card width 420px; card padding 32px; no distracting hero image.

**Components/behavior:** name (register only), email, password, confirm password; show/hide password button; inline errors; submit loading; error summary at form top with focus; password requirements visible before error. Keyboard order follows visual order. Avoid requiring social login.

### Screen A — Home / Trip List

**Mobile 375px:** top bar (brand + profile, 56px); `สวัสดี, {name}` / `ทริปของฉัน`; action row with primary `+ สร้างทริป` and secondary `เข้าร่วมทริป`; trip cards single column, gap 12px, card padding 16px. Card: name + destination, date range, total expense aligned right or next line, member count/avatar stack, Drive status badge, full-width `เปิดทริป` button or clickable card with explicit button.

**Desktop 1280px:** header and page title; actions aligned right; card grid 2 or 3 columns (min 300px); card same data hierarchy; optional recent activity not required.

**Create trip form:** modal/page with name (required), destination, date range, currency select (required), optional budget; one primary submit. **Join:** invite-code input and preview before join. Drive badge: `Google Drive`, `Local fallback`, `กำลัง sync`, `ต้องตรวจสอบ` with icon + label.

### Screen B — Trip Dashboard Shell

**Mobile 375px:** header: back arrow (44px) + trip title (truncate at 1 line) + overflow menu; subline destination/date/currency; horizontally scrollable summary cards (each 156–180px wide) for Total Spend, My Share, Paid by Me, Shared Spend/Remaining Budget; segmented tabs 4 equally sized labels with active underline; page tab content; sticky bottom CTA `+ เพิ่มค่าใช้จ่าย` height 56px + safe-area padding.

**Desktop 1280px:** breadcrumb top; title + destination/date/currency + trip menu; KPI cards 4 columns, equal height 116–136px; tabs full width below; CTA top-right in page header (not sticky) and optionally sticky lower right only on Expenses; content max 1200px.

**Summary card meaning:** Total Spend = all expenses; My Share = split responsibility; Paid by Me = actual payments; Shared Spend = amount split among >1 members (define based on expense share); Remaining Budget shown only when trip budget exists, otherwise use Outstanding/Net balance with a specific label. Never mix these numbers in a single unlabeled “My Spend”.

### Screen C — Expenses Tab (Card + Table)

**Mobile 375px:** search input full width (44px); `ตัวกรอง` button opens bottom sheet; applied filter chips horizontally scroll. Each expense row is a clean card/list row: left category icon (40px container), center title + date + paid-by, right amount (tabular numerals) + receipt/status mini badge; target height min 76px; chevron or full-row open. Overflow menu has Edit/Delete for authorized roles. Group by date optionally with subtotal header; avoid dense grid or tiny text.

**Desktop 1280px:** filter toolbar with search and compact selects for Category, Member, Date, Paid By, Receipt Status; active filter chips beneath; responsive table columns: Date, Expense (title + optional merchant), Category, Paid by, Amount, Split, Receipt, Actions. Header 44px, row 60–68px, sticky header if list scrolls; right-align amounts; row hover and keyboard focus; actions appear on hover but remain discoverable to keyboard. Keep table within container; at narrower desktop hide Split before title/amount.

**Filter bottom sheet:** full-width mobile sheet (max height 85vh), labeled controls, `แสดงผล N รายการ` primary and `ล้างทั้งหมด` secondary. Date filter offers presets (ทั้งหมด, วันนี้, 7 วัน, กำหนดเอง). Search remains queryable.

**RBAC:** owner/editor see actions; viewer sees identical data, no edit/delete controls and optional read-only notice. Do not show disabled destructive buttons without explanation. API remains authorization source.

### Screen D — Add / Edit Expense

**Mobile 375px:** full-screen page/sheet, header with close + `เพิ่มค่าใช้จ่าย`; progress only if two stages, but keep one form after image selection. Choice tiles `ถ่ายใบเสร็จ` (camera) / `เลือกรูป` / text action `กรอกเอง`; upload target >= 48px. Image preview width full, max height 220px, object-fit contain. AI status strip below image. Fields one column: Title/Merchant, Amount + Currency (paired when width allows), Date, Category, Paid by, Split. Required label and optional label visible. CTA footer sticky `บันทึกค่าใช้จ่าย` 52px and safe-area bottom; secondary `ยกเลิก` in header.

**Desktop 1280px:** dialog width 640px; optional 2-column form after receipt upload; receipt preview side panel up to 220px wide with form beside it if >= 720px dialog content, otherwise stack. Dialog body scrolls; action footer remains visible.

**Low-friction sequence:**

```text
Open Add → [Take photo | Choose image | Enter manually]
       → image preview → AI scanning (cancel/retry available)
       → editable draft (AI badges on inferred fields)
       → choose Paid by + Equal/Custom split preview
       → Save → success + expense list
```

**Fields and defaults:**

| Field | Required | Default / behavior |
|---|---|---|
| Title / merchant | yes | AI value or blank; max length per data model |
| Amount | yes | AI value or blank; positive decimal only; display trip currency |
| Currency | yes | trip currency; editable only if multi-currency is supported |
| Expense date | yes | AI date or today; timezone-aware local date |
| Category | yes | AI suggestion or Other; editable dropdown with icon |
| Paid by | yes | current user; select trip member |
| Split type | yes | Equal among selected members |
| Split members | yes for shared expense | all active members selected by default; allow self-only |
| Custom shares | custom only | amount per member; total must equal expense amount to minor unit |
| Note | no | collapsed optional field |
| Receipt image | no | preserve attachment if OCR fails |

**AI field presentation:** AI values have `AI` badge and inline confidence; low-confidence fields have subtle `ai-bg` plus helper “ตรวจสอบข้อมูลนี้”; once manually edited, remove inferred styling/badge or mark `แก้ไขแล้ว`. Explain Local fallback mode in status badge, not as AI verified. Raw extraction is secondary detail, not the form's default.

**Validation:** amount > 0; required fields; date valid; at least one split member; custom shares equal total; currency supported. Inline message below field, error summary only if multiple; focus first invalid field on submit. On save failure retain all values and image.

**Scanning/errors:** upload progress, `กำลังอ่านใบเสร็จ`; timeout/retry; unsupported file type/size; blurry/unreadable; no API configured/local fallback; parse partial result; duplicate suspicion. Never silently discard or overwrite manually edited values when retrying.

### Screen E — Summary & Settlement

**Mobile 375px:** period selector at top; natural-language insight banner (one or two sentences, e.g. category highest / amount owed) with `ข้อมูลคำนวณจากรายการที่บันทึก` and dismiss only if non-critical. Category summary cards in 2-column grid; daily spend compact bar chart with accessible text/table equivalent; member balance cards in vertical list showing Paid, Share, Balance; settlement cards `A จ่ายให้ B · ฿X` with balance direction text; export button opens bottom sheet.

**Desktop 1280px:** insight banner full width; category cards 3 columns; daily chart ~55% width beside member balance table ~45%; member table columns Member / Paid / Share / Balance; settlement cards below; export control top-right. Chart axis labels, currency, and date range are explicit; do not rely on hover tooltip alone.

**Export:** menu actions `Download CSV` and `Save to Google Drive`; report includes selected period and currency label; local fallback shows `บันทึกลง Local Drive Mirror` if that is configured behavior. Confirm only for actions that overwrite; ordinary new export should proceed and show result. Errors preserve selection and offer retry/download alternative.

### Screen F — Members

**Mobile 375px:** `สมาชิก N คน` header; owner-only invite card with copyable invite code (code in selectable text, copy button >=44px), optional email invite field; member cards with avatar/name/email, role badge, owner marker, menu. Role management opens bottom sheet; remove opens confirm dialog. Explain role capabilities under invite controls.

**Desktop 1280px:** invite panel 360px alongside member table/list; columns Member, Email, Role, Joined, Actions. Owner sees role select and remove action. Copy invite code shows toast `คัดลอกรหัสแล้ว` and keyboard accessible live region.

**Role badge:** Owner (`Crown`), Editor (`Pencil`), Viewer (`Eye`) with text. Role edits require immediate save feedback; owner cannot remove self without explicit ownership transfer flow (out of scope; disable with explanation).

### Screen G — Receipts

**Mobile 375px:** view toggle Gallery/List; 2-column image thumbnails (min 150px), card title/date/amount and AI + Drive badges; list view is default if image thumbnails unavailable. Tap opens full-screen preview with pinch/zoom support where available, close button, linked expense summary, AI status, expandable raw extraction, storage location and retry sync for permitted roles.

**Desktop 1280px:** gallery 3–4 columns or table with columns Preview, Expense, Date, AI Status, Storage, Actions; detail opens side drawer 420px with image and metadata. Use thumbnails with loading placeholder; full image has alt text like “ใบเสร็จจาก {merchant}, {date}, {amount}”.

**Status taxonomy:** AI: `Pending`, `Scanning`, `Extracted`, `Partial`, `Local fallback`, `Failed`; storage: `Google Drive synced`, `Syncing`, `Sync failed`, `Local fallback`. Keep these two independent; a successful OCR does not imply Drive sync.

## 7. States, Edge Cases & Feedback

### Empty states

- No trips: concise explanation + primary `สร้างทริป` and secondary `เข้าร่วมทริป`
- No expenses: `ยังไม่มีค่าใช้จ่าย` + `เพิ่มรายการแรก`; viewer sees read-only text and invite owner/editor contact direction
- No results after filter: `ไม่พบรายการที่ตรงกัน` + `ล้างตัวกรอง`
- No receipts: explain receipts appear after attaching image; CTA add expense if editable
- No settlement due: `ตอนนี้ยอดสุทธิสมดุลแล้ว` with accessible check icon
- No budget: omit budget card or show `ยังไม่ได้ตั้งงบ`; never display zero as if budget were set

### Loading & network states

- Use skeletons matching final card/table dimensions to prevent layout jump; spinner only for local button action
- Trip list/card skeleton, table row skeleton, receipt thumbnail placeholder
- Save button disables duplicate submit and shows `กำลังบันทึก`; if upload/sync continues after save, show independent status
- Offline/network loss banner with retry; preserve current form and filters

### Error and validation feedback

- Inline errors under fields; summary at form top for multi-error submit; connect error with `aria-describedby`, set `aria-invalid=true`
- Server error message gives next step: retry, check connection, or contact owner; no stack trace or secret info
- Delete/remove are destructive: confirmation names the expense/member and explains whether historical records remain
- Date order, unsupported currency, invalid amount, split mismatch, duplicate upload and expired invite are handled explicitly
- Retry actions are idempotent where possible; display a request state to avoid duplicate expenses

### Viewer mode

- Viewer can navigate, filter, search, open expense/receipt and export if policy permits
- Hide add/edit/delete, invite-management, role controls and sync-retry actions; show no disabled primary CTA
- On detail pages, optionally display `คุณมีสิทธิ์ดูอย่างเดียว` once per section, not repeatedly on every row

## 8. Accessibility Checklist (WCAG 2.2 AA target)

- [ ] Text contrast >= 4.5:1 for normal text and >= 3:1 for large text; UI boundaries/focus indicators >= 3:1 where applicable
- [ ] Color is never the only indicator; status/category includes icon and visible text
- [ ] Keyboard-only navigation reaches all controls in logical DOM order; visible focus ring (`2px` brand outline + offset)
- [ ] Dialog/sheet has accessible name, focus trap, Escape behavior, and focus returns to trigger
- [ ] Inputs have persistent labels; placeholder is not the only label; errors are associated and announced
- [ ] Icon-only controls have descriptive accessible names; decorative icons are hidden from screen readers
- [ ] Live regions announce save, copy, upload, OCR, sync, and validation outcomes without interrupting typing
- [ ] Minimum touch target 44×44px on mobile; adequate spacing between destructive and primary actions
- [ ] Tables use semantic `table`, `thead`, `th scope`; responsive mobile rows expose equivalent labeled data
- [ ] Charts include text summary or data table; keyboard and screen-reader users can obtain values
- [ ] Images have meaningful alt text; receipt preview has zoom controls and close label
- [ ] Reduced motion preference is respected; no flashing or status conveyed by motion only
- [ ] Thai and English copy wraps without clipping; dynamic amounts/dates do not overlap; 200% zoom and narrow viewport reflow
- [ ] Auth errors do not reveal account existence; password fields support paste/password managers

## 9. Copy and Formatting Rules

- Use concise Thai UI labels with English term in parentheses only when it helps distinguish a financial concept (e.g. `ส่วนของฉัน (My share)`).
- Use the trip's configured locale/currency for display. Store and calculate in exact minor units; UI uses locale formatting and rounding consistent with model.
- Date display: localized short date in lists, full date in detail; include year where ambiguity exists.
- Negative balances include explicit direction text (`รับคืน` / `ต้องจ่าย`) and sign; do not rely on red/green alone.
- Drive/AI badges describe actual state. `AI extracted` means fields were produced by provider; `Local fallback` must not be presented as external AI processing.

## 10. Implementation Acceptance Checklist

- [ ] All screens 0, A–G render at 375px and 1280px without horizontal overflow
- [ ] Primary add flow works with image, OCR success/partial/failure/local fallback, edits, split preview, save, and preserved draft on error
- [ ] Manual expense creation and edit use same validation and split preview as AI draft
- [ ] Expense filters combine and clear; desktop table and mobile rows show equivalent information
- [ ] Summary clearly differentiates total, paid, share, balance and settlement direction
- [ ] Owner/editor/viewer controls match permissions; viewer never sees actionable edit affordances
- [ ] Receipt AI and Drive statuses are independent and readable with text + icon
- [ ] Empty/loading/error/success states are implemented for every major surface
- [ ] Focus, keyboard, touch target, contrast, Thai/English wrapping and screen-reader labels satisfy checklist
