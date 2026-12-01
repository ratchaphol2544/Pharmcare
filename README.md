# Pharmcare — Antibiotic TDM & PK Tool

เว็บคำนวณ TDM (Vancomycin / Gentamicin / Amikacin) พร้อม Empirical, 1-Level, 2-Level, Bayesian (MAP),
กลุ่ม HD / PD / CRRT, AUC แบบ trapezoidal, Dashboard เคส และตัวอย่างเวลาเจาะ

> เครื่องมือช่วยคำนวณสำหรับเภสัชกร — ค่า population, เป้า AUC/pre-HD และพารามิเตอร์ HD/CRRT/PD ต้องตรวจให้ตรงกับนโยบายโรงพยาบาลก่อนใช้กับผู้ป่วยจริง

## โครงสร้าง

```
public/index.html            หน้าเว็บทั้งหมด (static)
functions/api/_middleware.js ตรวจ Cloudflare Access JWT ทุก request ของ /api/*
functions/api/me.js          GET  /api/me           ผู้ใช้ปัจจุบัน
functions/api/cases/index.js GET  /api/cases        รายการเคส
functions/api/cases/[an].js  PUT  /api/cases/:an    บันทึก/ลบ (tombstone) แบบ last-write-wins
wrangler.toml                ผูก D1 (binding = DB)
schema.sql                   schema ของตาราง cases
```

## ติดตั้งบน Cloudflare Pages (ทำครั้งเดียว)

1. **Pages → Create → Connect to Git** เลือก repo นี้
   - Project name: `pharmcare` (ให้ตรงกับ `name` ใน wrangler.toml)
   - Build command: *(ว่าง)*  ·  Build output directory: `public`
2. D1 database `pharmcare-tdm` สร้างไว้แล้ว และผูกผ่าน `wrangler.toml` (ถ้า dashboard ไม่อ่านไฟล์นี้ ให้ไปที่ Settings → Bindings → เพิ่ม D1, variable name `DB`)
3. **ป้องกันด้วย Cloudflare Access (จำเป็น — ไม่งั้น API จะตอบ 503 และใช้ได้แค่ในเครื่อง)**
   - Zero Trust → Access → Applications → Add → Self-hosted
   - Domain: `pharmcare.pages.dev` (และ `*.pharmcare.pages.dev` เพื่อครอบ preview)
   - Policy: Allow เฉพาะอีเมลของทีม (หรือโดเมนโรงพยาบาล)
   - คัดลอก **Application Audience (AUD) tag** และ **team domain**
4. **Pages → Settings → Variables and Secrets** (Production และ Preview) เพิ่ม
   - `TEAM_DOMAIN` = `https://<ชื่อทีม>.cloudflareaccess.com`
   - `POLICY_AUD` = AUD tag จากข้อ 3
5. Redeploy แล้วเปิดเว็บ — ป้าย **Cloud: ซิงก์แล้ว** ที่หัวเว็บแสดงว่าใช้งานได้

`ALLOW_ANON=1` ใช้ทดสอบเท่านั้น ห้ามตั้งใน production

## ข้อมูลที่เก็บ

- เก็บเฉพาะ Bed, AN, หมายเหตุ/ชื่อย่อ และข้อมูลที่ใช้คำนวณ — **อย่าใส่ชื่อ-นามสกุลจริง**
- เก็บทั้งในเบราว์เซอร์ (localStorage) และ D1; ใช้งานออฟไลน์ได้ แล้วซิงก์เมื่อกลับมาออนไลน์
- การลบเคสเหลือเพียง tombstone (AN + เวลา) ไม่เก็บข้อมูลผู้ป่วย
- ก่อนใช้จริง ตรวจนโยบายข้อมูลผู้ป่วยของโรงพยาบาล (ที่ตั้งข้อมูล, การเข้าถึง, ระยะเวลาเก็บ)
