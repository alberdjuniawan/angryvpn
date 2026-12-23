# AngryVPN

Platform manajemen dan etalase layanan VPN/proxy lintas batas dengan split routing otomatis, dibangun dengan **TypeScript + Next.js (React + Tailwind CSS) + Node.js (Express.js) + Prisma + PostgreSQL + Redis + Marzban (Xray-core)**.

## Struktur Repository (Best Practice)

```text
angryvpn/
├── .github/workflows/
│   ├── ci.yml                      # CI: typecheck, Jest test, build API & Web, validasi Compose
│   └── deploy.yml                  # CD: deploy otomatis ke server prod lewat self-hosted runner
├── docker-compose.yml              # Stack development lokal
├── docker-compose.prod.yml         # Stack produksi (Nginx reverse proxy, memory limits, healthcheck)
├── infra/
│   ├── nginx/angryvpn.bccdev.id.conf
│   ├── postgres/init-databases.sql
│   └── marzban/                    # Konfigurasi Xray & kebijakan Rute Pintar
└── apps/
    ├── api/                        # Backend Express.js + TypeScript + Prisma + Redis
    │   ├── prisma/schema.prisma    # Skema database PostgreSQL
    │   ├── tests/                  # Integration tests (Jest + Supertest + in-memory Prisma)
    │   └── src/
    │       ├── app.ts              # Factory Express app, CORS, Helmet, Swagger, mount modules
    │       ├── server.ts           # Bootstrap HTTP server, seed awal, cron scheduler, graceful shutdown
    │       ├── config/             # env.ts, catalog.ts, cacheKeys.ts
    │       ├── db/                 # prisma.ts (singleton client), seed.ts (data awal)
    │       ├── integrations/       # marzban.client.ts (adapter API eksternal Marzban)
    │       ├── jobs/               # automation.job.ts (auto-expire, usage sync, TCP probe, audit log)
    │       ├── lib/                # asyncHandler.ts, errors.ts, redis.ts, security.ts, serializers.ts
    │       ├── middleware/         # auth.ts (JWT/RBAC/X-Admin-Key), validate.ts (Zod), rateLimiter.ts, errorHandler.ts
    │       ├── docs/openapi.ts     # Spesifikasi OpenAPI 3.0.3 (/docs & /openapi.json)
    │       └── modules/            # Modular layered architecture per fitur
    │           ├── auth/           # auth.schema.ts, auth.service.ts, auth.routes.ts
    │           ├── public/         # public.schema.ts, rutePintar.service.ts, public.routes.ts
    │           ├── portal/         # portal.schema.ts, portal.service.ts, portal.routes.ts
    │           └── admin/          # admin.schema.ts, admin.service.ts, admin.routes.ts
    └── web/                        # Frontend Next.js 15 App Router + TypeScript + Tailwind CSS
        └── src/
            ├── app/                # Halaman tipis sebagai orkestrator route
            │   ├── page.tsx        # Storefront landing page (/)
            │   ├── portal/page.tsx # Portal pelanggan (/portal)
            │   └── admin/page.tsx  # Konsol operator (/admin)
            ├── hooks/useMotion.ts  # Hook aksesibilitas motion & scroll section
            ├── lib/api/            # Typed API client modular (re-export lewat index.ts)
            │   ├── client.ts       # Fetch wrapper + auto refresh token retry
            │   ├── types.ts        # Kontrak TypeScript request/response
            │   ├── format.ts       # Formatter IDR & GB
            │   ├── public.ts       # Endpoint katalog, node, cek rute
            │   ├── auth.ts         # Login & logout
            │   ├── portal.ts       # Trial, order, bukti bayar, addon, reseller
            │   └── admin.ts        # Overview, order, subscription, server CRUD, policy
            └── components/
                ├── shared/         # Navbar, Footer, GuardianLogo, MotionPrimitives
                ├── sky/            # WorldSkyCanvas & generator awan FBM
                ├── landing/        # HeroSection, FeaturesBand, RutePintarLab, PricingConfigurator, GuideAndFaq, TrialAndOrderModals
                ├── portal/         # PortalAuthCard, PortalSubscriptionCard, PortalOrdersList
                └── admin/          # AdminAuthGate, AdminKpiGrid, AdminCharts, AdminOverviewTab, AdminOrdersTab, AdminServersTab, AdminPolicyTab
```

## Alur Request Backend (Panduan Belajar)

Urutan eksekusi satu request API di `apps/api/src`:

```text
Request -> middleware (CORS, Helmet, Rate Limit, Auth/RBAC, Zod validateBody/validateQuery)
        -> module.routes.ts (dibungkus asyncHandler agar error otomatis masuk errorHandler)
        -> module.service.ts (logika bisnis, transaksi Prisma, cache Redis, adapter Marzban)
        -> serializers.ts (konversi model DB ke format JSON API snake_case)
        -> Response JSON (atau errorHandler terpusat jika gagal)
```

Mulai baca kode dari urutan berikut:
1. `apps/api/src/server.ts` lalu `apps/api/src/app.ts`
2. `apps/api/prisma/schema.prisma`
3. `apps/api/src/modules/auth/` (JWT access + rotating refresh token + replay revocation)
4. `apps/api/src/modules/portal/` (klaim trial, order, pembayaran, reseller)
5. `apps/api/src/modules/admin/` (RBAC operator, telemetry, node CRUD, policy)
6. `apps/web/src/lib/api/` lalu `apps/web/src/app/admin/page.tsx` dan `apps/web/src/components/admin/`

## Menjalankan Secara Lokal

```bash
cp .env.example .env
docker compose up -d --build
```

Alamat lokal bawaan:
- Storefront: `http://localhost:3000`
- Portal Pelanggan: `http://localhost:3000/portal`
- Konsol Operator: `http://localhost:3000/admin`
- Backend Health: `http://localhost:8080/health`
- Swagger OpenAPI Docs: `http://localhost:8080/docs`
- Marzban Panel: `http://127.0.0.1:8000/docs`

## CI/CD Produksi

Setiap `git push` ke branch `main` menjalankan alur otomatis:
1. **CI** (`.github/workflows/ci.yml`): menjalankan `npm ci`, `prisma generate`, `typecheck`, `jest`, `build` untuk API & Web, serta validasi `docker-compose.yml` dan `docker-compose.prod.yml`.
2. **Deploy Production** (`.github/workflows/deploy.yml`): berjalan di self-hosted runner server `beto` (`alberd-pg`), menyalin source ke `/home/dev/angryvpn`, menjalankan `docker compose -f docker-compose.prod.yml up -d --build --remove-orphans`, menunggu healthcheck API (`127.0.0.1:8090/health`) dan Web (`127.0.0.1:3020/`), lalu membersihkan image/build cache lama.

Nginx di server memetakan domain `angryvpn.bccdev.id`:
- `/api/`, `/health`, `/openapi.json`, `/docs` -> `http://127.0.0.1:8090`
- `/` -> `http://127.0.0.1:3020`

## Pengujian Lokal

```bash
cd apps/api && npx prisma generate && npm run typecheck && npm test && npm run build
cd ../web && npx tsc --noEmit && npm run build
```
