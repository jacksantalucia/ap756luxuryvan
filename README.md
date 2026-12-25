# AP756 Luxury Van

เว็บแอปบริการเช่ารถตู้ VIP พร้อมคนขับ ธีมดำ-แดง หรูหรา Mobile First พร้อมลูกเล่น 3D
(โมเดลรถตู้ 3 มิติหมุนได้ 360°, ผังที่นั่งภายในแบบ 3D, การ์ดเอียงตามเมาส์)

| ส่วน | เทคโนโลยี | โฟลเดอร์ |
|---|---|---|
| Frontend | Next.js 14 (App Router, TypeScript) | `frontend/` |
| Backend API | Laravel 13 (PHP 8.3+) | `backend/` |
| Database | PostgreSQL 16 | (docker-compose หรือติดตั้งเอง) |
| Payment | Beam Checkout: ThaiQR PromptPay + Credit/Debit Card | `backend/app/Services/BeamPayment.php` |

## ฟีเจอร์

- **หน้าแรก**: Hero พร้อมรถตู้ 3D หมุนได้ เลือกสลับรุ่น, บริการ (สนามบิน / ธุรกิจ / ทริปส่วนตัว), รถทุกรุ่นที่เปิดให้จอง, จุดเด่น (รถสะอาด ดูแลดี, คนขับสุภาพ, ขับขี่ปลอดภัย, ราคาเป็นมิตร), ช่องทางติดต่อ
- **รายละเอียดรถ** `/vehicles/[slug]`: Mercedes-Benz Sprinter, Toyota ALPHARD 40, ALPHARD 30: จำนวนที่นั่ง กระเป๋า ลูกเล่น และ **ผังที่นั่ง 3D** แตะที่นั่งเพื่อดูฟีเจอร์ (นวด, ปรับไฟฟ้า, ที่พักขา ฯลฯ)
- **ฟอร์มจอง 3 ขั้นตอน** `/booking`
  1. ประเภทบริการ, จุดรับ/จุดส่ง (พิมพ์ที่อยู่ + ปุ่ม **เปิด Google Maps** → ปักหมุด → แชร์ → คัดลอกลิงก์ → วางกลับมา; ระบบอ่านพิกัดจากลิงก์ รวมถึง `maps.app.goo.gl`), ใช้ตำแหน่งปัจจุบัน, รูปแบบเช่า (เที่ยวเดียว / เหมาชั่วโมง / เหมารายวัน), วันที่-เวลารับและสิ้นสุด, จำนวนผู้โดยสาร
  2. เลือกรถ (กรองตามจำนวนที่นั่ง แสดงราคาแต่ละรุ่น)
  3. ชื่อ-นามสกุล, เบอร์โทรศัพท์, หมายเหตุ
- **ประเมินราคาอัตโนมัติ** แบบเรียลไทม์ (`POST /api/quote`)
- **ชำระเงิน** `/payment/[code]`: มัดจำ 30% หรือเต็มจำนวน ผ่าน ThaiQR หรือบัตร → Beam hosted checkout → webhook ยืนยัน
- **สถานะการจอง** `/booking/[code]` สถานะอยู่บนสุดพร้อมรถบนเส้นทาง 5 จุด (จองแล้ว → ยืนยันแล้ว → ถึงจุดรับ → รับแล้ว → ส่งถึงแล้ว) อัปเดตเองทุก 30 วินาทีตั้งแต่ 24 ชั่วโมงก่อนเดินทาง ตามด้วยตั๋ว รายละเอียด ราคา และช่องทางติดต่อ (ตัวอย่างทุกสถานะ `/lab/booking`)
- **ตั๋วโดยสารพร้อม QR** หลังชำระเงิน บันทึกเป็นรูปได้ สแกนแล้วเปิดการจองของตัวเอง และเปิดดูซ้ำได้จากปุ่ม “ดูตั๋ว” ใน `/my-booking` ซึ่งแสดงสถานะคนขับด้วย (ตัวอย่าง `/lab/ticket`)
- **เลขที่จองบอกช่องทาง** เช่น `APLN8S55LE` = `AP` + ช่องทาง 2 ตัว + สุ่ม 6 ตัว: `APWB` เว็บไซต์, `APLN` LINE, `APFB` Facebook, `APWA` WhatsApp, `APWC` WeChat, `APAG` Agent, `APSM` SMS (เลขเก่า 8 ตัว ทั้งแบบ `AP8S55LE` และ `LN8S55LE` ยังใช้ได้) ช่องทางมาจากแชทที่บอทจอง ลิงก์แนะนำของ Agent (`?ref=`) หรือ `?ch=line|facebook|whatsapp|wechat|sms` ในลิงก์ที่ลูกค้าเข้าเว็บ คัดลอกลิงก์ได้ที่ Back office → แจ้งเตือน / ช่องทาง → ช่องทาง
- **ติดต่อ**: โทร 089-448-4888, 096-194-8595, LINE, WhatsApp, Facebook, WeChat (ปุ่มลอย + ส่วนติดต่อ)

## สูตรคำนวณราคา

`backend/app/Services/PricingService.php` (ฝั่ง frontend มี `lib/pricing.ts` ไว้ใช้สำรองเมื่อเรียก API ไม่ได้เท่านั้น)

| รูปแบบ | สูตร |
|---|---|
| เที่ยวเดียว | `base_fare` (รวม `included_km` กม.แรก) + กม.ที่เกิน × `price_per_km`; ระยะทาง = ระยะเส้นตรงระหว่างหมุด × 1.3 |
| เหมาชั่วโมง | max(ชั่วโมง, `min_hours`) × `hourly_rate` |
| เหมารายวัน | จำนวนวัน × `daily_rate` (10 ชม./วัน) |
| เพิ่มเติม | รับส่งสนามบิน +฿200, รับช่วง 22:00-06:00 +15%, ปัดขึ้นเป็นหลักสิบ |

อัตราตั้งต้นอยู่ใน `backend/database/seeders/VehicleSeeder.php` (เป็นค่าตัวอย่าง ใส่ให้เฉพาะตอนที่ยังไม่มีรถในระบบ หลังจากนั้น **กรุณาปรับให้ตรงกับเรตจริง** ใน Back office)

## ภาษาบนเว็บลูกค้า (ไทย / English / 简体中文)

ปุ่มเปลี่ยนภาษาอยู่บนแถบหัวเว็บ เข้าเว็บครั้งแรกเป็นภาษาไทยเสมอ (ไม่เดาจากเบราว์เซอร์) ภาษาที่เลือกเก็บในคุกกี้ `ap756_lang` 1 ปี ลิงก์ทุกแบบใช้ได้เหมือนเดิมและไม่เปลี่ยนตามภาษา Back office และ Driver Portal เป็นภาษาไทยอย่างเดียว

- **ข้อความบนเว็บ** อยู่ใน `frontend/lib/i18n/th.ts`, `en.ts`, `zh.ts` เพิ่มข้อความใหม่ต้องใส่ให้ครบ 3 ไฟล์ ไม่อย่างนั้น `npm run typecheck` จะไม่ผ่าน
- **เนื้อหาจากหลังบ้าน** (รถ โปรโมชั่น ประกาศ FAQ ข้อความหน้าแรก Thai Journey) ใช้ตามลำดับ: คำแปลที่พนักงานกรอกใน CMS → คำแปลในระบบ (`frontend/lib/i18n/content.ts`) → ภาษาไทย ถ้าแก้ข้อความไทยใน CMS ต้องใส่คำแปลใหม่ด้วย เพราะคำแปลในระบบจับคู่กับข้อความไทยเดิม
- **ข้อความจาก API** (ข้อผิดพลาด รายการราคา) แปลเมื่อส่ง `?lang=en` หรือ `?lang=zh` คำแปลอยู่ใน `backend/lang/` รายการราคาที่บันทึกในการจองเป็นภาษาไทยเสมอ
- ข้อความแจ้งเตือนลูกค้าทางแชทและ SMS ยังเป็นภาษาไทย

## วิธีรัน

### แบบที่ 1: Docker (ง่ายที่สุด)

```powershell
docker compose up --build
```

- เว็บ: http://localhost:3000
- API: http://localhost:8000/api/vehicles

### แบบที่ 2: รันแยกเอง

ต้องมี PHP 8.3+ (extension `pdo_pgsql`, `openssl`, `mbstring`, `curl`, `fileinfo`, `gd`, `zip`), Composer, Node.js 20+, PostgreSQL

```powershell
# Backend
cd backend
composer install
copy .env.example .env
php artisan key:generate
# สร้างฐานข้อมูล ap756_luxury_van ใน PostgreSQL แล้วแก้ DB_* ใน .env
php artisan migrate --seed
php artisan serve            # http://localhost:8000
```

```powershell
# Frontend
cd frontend
npm install
copy .env.example .env.local
npm run dev                  # http://localhost:3000
```

ทดสอบ backend: `php artisan test`

## ตั้งค่า Beam Payment

1. สมัคร/เข้า Lighthouse (playground: https://playground-lighthouse.beamcheckout.com)
2. Developers → API Keys → ใส่ `BEAM_MERCHANT_ID`, `BEAM_API_KEY` ใน `backend/.env`
3. Developers → Webhook Settings → URL `https://<your-api-domain>/api/webhooks/beam`, เลือก event `payment_link.paid`, `charge.succeeded`, `charge.failed`, คัดลอก HMAC key ใส่ `BEAM_WEBHOOK_SECRET`
4. ขึ้น production เปลี่ยน `BEAM_BASE_URL=https://api.beamcheckout.com` และใช้คีย์ production

ถ้า **ไม่ใส่** merchant id / api key ระบบจะทำงานใน **Mock mode**: ปุ่มชำระเงินจะพาไปหน้าจำลอง `/payment/mock` (ไม่มีการตัดเงินจริง) เพื่อทดสอบ flow ได้ครบ

ความปลอดภัย: เลขบัตรกรอกบนหน้า Beam เท่านั้น ระบบนี้ไม่รับหรือเก็บข้อมูลบัตร, webhook ตรวจลายเซ็น HMAC-SHA256 (`X-Beam-Signature`), ราคาและพิกัดคำนวณใหม่ที่ฝั่ง server เสมอ

## API

ทุก path ด้านล่างรับ `?lang=en` หรือ `?lang=zh` เพื่อให้ข้อความที่ส่งกลับเป็นภาษานั้น

| Method | Path | คำอธิบาย |
|---|---|---|
| GET | `/api/vehicles` | รายการรถ |
| GET | `/api/vehicles/{slug}` | รายละเอียดรถ + ผังที่นั่ง |
| POST | `/api/maps/resolve` | `{url}` → พิกัดจากลิงก์ Google Maps |
| POST | `/api/quote` | ประเมินราคาทุกรุ่น |
| POST | `/api/bookings` | สร้างการจอง |
| GET | `/api/bookings/{code}` | ดูการจอง |
| POST | `/api/bookings/{code}/payments` | `{method: card\|qr_promptpay, plan: deposit\|full}` → `checkout_url` |
| POST | `/api/webhooks/beam` | Beam webhook |

## สิ่งที่ต้องแก้ก่อนใช้งานจริง

- `frontend/lib/site.ts`: ลิงก์ Facebook page, LINE OA ID, WeChat ID (ตอนนี้เป็นค่าชั่วคราว ระบุ `TODO`)
- อัตราค่าบริการในตาราง `vehicles`
- คีย์ Beam production
- `backend/.env`: `APP_ENV=production`, `APP_DEBUG=false` (ถ้ายังเป็น `local` และไม่มีคีย์ Beam ใครก็กด "จ่ายเงิน" ในหน้าจำลองได้) และเปลี่ยนรหัสผ่านฐานข้อมูล
- เปิดเว็บและ API ผ่าน HTTPS และใส่ IP ของ reverse proxy ใน `TRUSTED_PROXIES`
- เปิด scheduler (`php artisan schedule:run` ทุกนาที) และสำรองฐานข้อมูลกับ `storage/app` ทุกวัน

## ระบบหลังบ้าน (Back Office) — path ลับ

ธีมขาว-แดง แยก layout จากหน้าเว็บลูกค้า เข้าที่ `http://localhost:3000/<NEXT_PUBLIC_ADMIN_PATH>` (ค่าอยู่ใน `frontend/.env.local`)

**Path ลับ:** `/admin` และ `/admin-api` ตอบ 404 เหมือนไม่มีหน้านี้ middleware จะ rewrite path ลับไปยังหน้า admin และ proxy `/<path ลับ>/api` ไปที่ Laravel `/api/<ADMIN_API_PREFIX>` ซึ่งก็เป็นค่าสุ่มเช่นกัน ค่าทั้งสองถูกฝังตอน build: ถ้าเปลี่ยนต้อง build ใหม่ และ `ADMIN_API_PREFIX` ต้องตรงกันทั้ง `frontend/.env.local` และ `backend/.env` (Docker: ตั้ง `ADMIN_PATH` และ `ADMIN_API_PREFIX` ในไฟล์ `.env` ข้าง docker-compose.yml) path ลับช่วยแค่ไม่ให้คนทั่วไปเจอหน้า login ส่วนความปลอดภัยจริงมาจากการ login, RBAC และการตรวจสิทธิ์ทุก API

| เมนู | ทำอะไรได้ | สิทธิ์ที่ต้องมี |
|---|---|---|
| แดชบอร์ด | KPI รายรับ งานวันนี้ รอยืนยันราคา ยังไม่มีคนขับ กราฟ 30 วัน | `dashboard.view` |
| คำสั่งจอง / ยืนยันราคา | ตรวจราคาประเมิน เพิ่มรายการปรับราคา ยืนยันราคา ยืนยัน/ปิด/ยกเลิกงาน บันทึกรับเงินสด/โอน | `orders.*` |
| Smart Dispatch | ปฏิทินคิวรถ 7/14 วัน แนะนำคนขับอัตโนมัติ กันงานทับซ้อน | `dispatch.*` |
| คนขับรถ / ลูกค้า | ข้อมูลคนขับ ใบขับขี่ รถประจำ · ข้อมูลลูกค้า ประวัติการจอง ยอดใช้บริการ | `drivers.*`, `customers.*` |
| การเงิน / บัญชี | รายได้ ค่าใช้จ่าย ภาษี (VAT/หัก ณ ที่จ่าย) มัดจำคงค้าง ส่งออก Excel/CSV/PDF | `finance.*` |
| CMS | รถและราคา ข้อมูลติดต่อ ข้อความหน้าแรก ประกาศ โปรโมชั่น FAQ พร้อมคำแปลอังกฤษ/จีน | `cms.manage` |
| IT | ผู้ใช้งาน · User Matrix (สิทธิ์ตามบทบาท) · Audit Log · สถานะระบบ · เซสชัน | `users.manage`, `roles.manage`, `audit.view`, `system.view` |

**ความปลอดภัย:** session token แบบสุ่ม เก็บเป็น httpOnly + SameSite=Strict cookie (Next.js proxy `/admin-api` → Laravel `/api/admin`), คำขอที่แก้ไขข้อมูลต้องมี `X-Requested-With`, ล็อกหลังรหัสผิด 5 ครั้ง, ผู้ใช้ใหม่ต้องเปลี่ยนรหัสชั่วคราว, ทุกการกระทำบันทึกใน Audit Log

**บัญชีแรก:** `php artisan db:seed` สร้าง IT Admin จาก `ADMIN_SEED_EMAIL` / `ADMIN_SEED_PASSWORD` ใน `backend/.env` (ถ้าไม่ใส่รหัส ระบบจะสุ่มให้และแสดงครั้งเดียว)

**ข้อมูลตัวอย่าง:** `php artisan db:seed --class=DemoDataSeeder` (คนขับ 6 คน ลูกค้าแท็ก `demo` การจอง ~80 รายการ ค่าใช้จ่าย และบัญชีพนักงานทดสอบต่อบทบาท `sales@ / dispatcher@ / accountant@ / contenteditor@ / manager@ap756.local` ใช้รหัสเดียวกับ admin)

**ทดสอบ:** `php vendor/bin/phpunit` ใช้ฐานข้อมูลแยก `ap756_test` (ถูกล้างทุกครั้ง)
