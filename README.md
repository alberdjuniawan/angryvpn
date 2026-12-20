# AngryVPN

Platform manajemen dan etalase layanan VPN/proxy lintas batas dengan split routing otomatis, dibangun penuh di atas **TypeScript + Next.js (React + Tailwind CSS) + Node.js (Express.js) + Prisma + PostgreSQL + Redis + Marzban (Xray-core)**.

## Arsitektur Monorepo

```text
angryvpn/
├── .github/workflows/ci.yml        # CI GitHub Actions (API Jest/TSC, Web TSC/Build, Compose check)
├── docker-compose.yml              # PostgreSQL 16, Redis 7, Marzban, Express TS API, & Next.js Web
├── .env.example                    # Template variabel lingkungan (jangan commit .env asli)
├── infra/
│   ├── postgres/init-databases.sql # Inisialisasi database angryvpn & marzban
│   └── marzban/
│       ├── xray_config.json        # VLESS-Reality TCP 443, VLESS-WS fallback, dan blackhole anti-abuse
│       └── templates/rute_pintar_policy.json
└── apps/
    ├── api/                        # Express.js + TypeScript + Prisma + Redis + Swagger + JWT/Refresh + RBAC + Jest
    └── web/                        # Next.js 15 App Router (React + TypeScript + Tailwind CSS)
```

## Fitur & Pengaman Inti Backend

1. **REST API + OpenAPI/Swagger**: Dokumentasi interaktif tersedia di `http://localhost:8080/docs` dan skema mentah JSON di `http://localhost:8080/openapi.json`.
2. **Authentication (JWT + Rotating Refresh Token)**: Access token berumur singkat (`15m`) + refresh token `7d` tersimpan ter-hash (`SHA-256`) di PostgreSQL (`refresh_tokens`), lengkap dengan cookie `HttpOnly`, rotasi token via `POST /api/auth/refresh`, deteksi token replay (mencabut seluruh sesi aktif bila token lama dipakai ulang), dan `POST /api/auth/logout`.
3. **Authorization (RBAC)**: Role bertingkat `USER`, `RESELLER`, dan `ADMIN` pada model `CustomerAccount`:
   - `USER`: klaim trial, pesan paket, kirim bukti bayar, lihat portal akun.
   - `RESELLER`: akses statistik komisi reseller (`GET /api/portal/reseller/stats`).
   - `ADMIN`: verifikasi order lunas/batal, kelola status node, ubah peran RBAC user (atau pakai header operator `X-Admin-Key`).
4. **Redis Cache & Rate Limiting**: Redis 7 menyimpan cache `/api/plans`, `/api/nodes/status` (di-invalidasi otomatis saat operator update kesehatan node), evaluasi rute `/api/routing/check`, serta *sliding-window rate limiter* untuk mencegah spam trial/login.
5. **Rute Pintar & Blackhole Anti-Abuse**: Satu kebijakan JSON menghasilkan profil per pelanggan (`clash.yaml`, `v2rayng-rules.json`, `shadowrocket.conf`, `sub.txt`, `qr.png`) serta memblokir BitTorrent, port SMTP `25`, dan IP privat di level Xray.

## Menjalankan Secara Lokal

```bash
cp .env.example .env
docker-compose up -d --build
```

Alamat lokal bawaan:
- Web Storefront: `http://localhost:3000`
- Portal Akun Pelanggan: `http://localhost:3000/portal`
- Konsol Operator: `http://localhost:3000/admin`
- Backend API & Healthcheck: `http://localhost:8080/health`
- Swagger UI OpenAPI Docs: `http://localhost:8080/docs`
- Marzban Panel & Docs: `http://127.0.0.1:8000/docs`

> **Catatan Produksi Sebelum Deploy ke VPS**: Generate keypair `VLESS REALITY` baru dengan `xray x25519`, ganti seluruh secret pada `.env` (`JWT_SECRET`, `JWT_REFRESH_SECRET`, `ANGRYVPN_ADMIN_API_KEY`, password PostgreSQL & admin Marzban), dan tempatkan API + Web di belakang domain & reverse proxy HTTPS/TLS.

## Pengujian Lokal

Backend (Jest + Supertest + TypeScript + Prisma):

```bash
cd apps/api
npx prisma generate
npm run typecheck
npm test
npm run build
```

Frontend (Next.js + TypeScript):

```bash
cd apps/web
npx tsc --noEmit
npm run build
```
