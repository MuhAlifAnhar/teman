# TEMAN — Task & Event Management Assistant (v1.0)

> *"Jangan Sekadar Mengingat Jadwal, Persiapkan Setiap Aktivitas."*

Aplikasi manajemen aktivitas, checklist persiapan, proyek, pengingat WhatsApp otomatis, asisten AI (Google Gemini), dan sinkronisasi Google Calendar berbasis **Next.js 16 + TypeScript + Tailwind CSS v4 + Firebase + Vercel**.

Seluruh integrasi berjalan dalam **mode asli penuh (strict)** tanpa data mock/demo.

---

## Fitur Lengkap (Phase 1–6)

1. **Foundation & Multi-user Security**
   - Firebase Authentication (Registrasi, Login, Logout, Lupa Kata Sandi, Verifikasi Email).
   - Cloud Firestore dengan isolasi data per `userId` (`firestore.rules` + `firestore.indexes.json`).
   - Firebase Storage (`storage.rules`) untuk lampiran aktivitas (maks 10 MB).
   - Next.js 16 `proxy.ts` + security headers + validasi Zod + enkripsi AES-256-GCM untuk token OAuth.
2. **Core Application**
   - Dashboard responsif (greeting zona waktu, jadwal hari ini, aktivitas berikutnya, perlu persiapan, deadline, tertunda, grafik 7 hari, Quick Add).
   - Activity Management CRUD (search, filter, pagination, pengulangan, multi-sesi, lampiran, duplikasi, catatan persiapan).
   - Kalender bulanan interaktif.
   - Preparation Checklist lintas aktivitas + persentase progres.
   - Project Management (klien, deadline, prioritas, progres, relasi aktivitas).
3. **Smart Reminder Engine & WhatsApp ApiWa**
   - Default interval: 3 hari, 2 hari, 1 hari, 21 jam, 18 jam, 12 jam, 6 jam, 3 jam, 1 jam, 30 menit + interval kustom.
   - Deduplikasi waktu otomatis (mis. 1 hari dan 24 jam = 1440 menit hanya mengirim sekali).
   - Quiet Hours (defer/skip) berdasarkan zona waktu pengguna (default `Asia/Makassar` / WITA).
   - Locking idempoten berbasis Firestore transaction, stale-lock recovery, batching, concurrency cap, retry exponential backoff, dan `notification_logs`.
   - Endpoint ApiWa lengkap: `sendMessesage`, `sendMessesageMedia`, `sendMessesageGroup`, `sendMessesageMediaGroup`, `cekWhatsappNumber`.
4. **AI Assistant (Google Gemini API)**
   - Provider modular (`lib/ai/provider.ts`, `lib/ai/gemini.ts`) dengan fallback model otomatis (`gemini-4-hydrogen` → `gemini-3.6-flash` → `gemini-flash-latest` → `gemini-2.5-flash-lite`).
   - `parseActivity()`, `generateChecklist()`, `summarizeSchedule()`, `generateDailyBriefing()`, `prioritizeActivities()`, `generatePreparationPlan()`.
   - Anti-halusinasi berbasis data Firestore asli, rate limiting, validasi schema Zod, selalu meminta konfirmasi pengguna sebelum menyimpan jadwal.
5. **Google Calendar & Optional Google Meet**
   - OAuth 2.0 server-side + HMAC CSRF state + enkripsi token AES-256-GCM (diblokir dari akses client).
   - Sinkronisasi dua arah dengan strategi konflik (`newest_wins`, `teman_wins`, `google_wins`, `manual`).
   - Pembuatan tautan Google Meet opsional & tombol Join Meeting.
6. **PWA & Mobile Push Notification (Addendum v1.1)**
   - Web App Manifest ([public/manifest.webmanifest](public/manifest.webmanifest)) dengan ikon 192×192, 512×512 (`any` & `maskable`), dan Apple touch icon 180×180.
   - Service Worker ([public/sw.js](public/sw.js)) dengan cache selektif (Static: Cache First, API/Sensitif: Network Only), fallback offline (`/offline`), penanganan FCM Web Push background & klik notifikasi ke halaman aktivitas.
   - Tombol **Install TEMAN** adaptif per browser (Chromium `beforeinstallprompt` + panduan 4 langkah Safari iOS).
   - Multi-device FCM Web Push (`users/{uid}/devices`, `users/{uid}/settings/notifications`, `push_notification_logs`), pembersihan otomatis token kedaluwarsa, dan halaman **Settings → Notifications**.
7. **Admin Dashboard & Freemium Usage Monitoring**
   - Role guard via Firebase custom claim `admin: true` atau env `ADMIN_UIDS`.
   - Agregasi `.count()` tanpa membaca isi aktivitas pribadi pengguna.
   - Monitoring kuota bulanan (`usage_monthly`) dan pengelolaan paket (`free` / `premium`).

---

## Panduan Setup Lokal

### 1. Pasang dependensi
```bash
npm install
```

### 2. Isi environment variable
Salin `.env.example` menjadi `.env.local` dan lengkapi seluruh nilainya:
```bash
cp .env.example .env.local
```

Generate `TOKEN_ENCRYPTION_KEY` (32 byte hex):
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Generate `SCHEDULER_SECRET`:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

### 3. Deploy aturan & indeks Firebase
```bash
firebase deploy --only firestore:rules,firestore:indexes,storage
```

### 4. Jalankan server pengembangan
```bash
npm run dev
```

---

## Daftar API (`/api/v1`)

- **Users:** `GET|PATCH|DELETE /api/v1/users/me`
- **Dashboard:** `GET /api/v1/dashboard`
- **Activities:** `GET|POST /api/v1/activities`, `GET|PATCH|DELETE /api/v1/activities/:id`, `POST /api/v1/activities/:id/duplicate`
- **Checklists:** `GET /api/v1/checklists`, `GET|POST /api/v1/activities/:id/checklists`, `PATCH|DELETE /api/v1/checklists/:id`
- **Projects:** `GET|POST /api/v1/projects`, `GET|PATCH|DELETE /api/v1/projects/:id`
- **Reminders:** `GET|POST /api/v1/reminders`, `PATCH|DELETE /api/v1/reminders/:id`
- **Notifications & Push:** `GET /api/v1/notifications`, `GET /api/v1/notifications/push-logs`, `GET|PATCH /api/v1/notifications/preferences`, `POST /api/v1/notifications/test-push`
- **Devices (Multi-device FCM):** `GET|POST /api/v1/devices`, `PATCH|DELETE /api/v1/devices/:deviceId`
- **Integrations:** `GET /api/v1/integrations`
- **WhatsApp:** `POST /api/v1/integrations/whatsapp/connect|test|check-number`
- **AI:** `POST /api/v1/ai/parse-activity|generate-checklist|daily-briefing|prioritize|preparation-plan`
- **Google Calendar:** `GET /api/v1/integrations/google/connect|callback`, `POST /sync`, `DELETE /disconnect`
- **Scheduler:** `POST|GET /api/v1/internal/scheduler/process-reminders` (dilindungi `SCHEDULER_SECRET` / `CRON_SECRET`)
- **Admin:** `GET /api/v1/admin/overview`, `GET /api/v1/admin/users`, `PATCH /api/v1/admin/users/:uid`

---

## Catatan Penting Produksi

1. **WhatsApp ApiWa (Outbound Only):** Dokumentasi ApiWa yang tersedia hanya menyediakan pengiriman pesan keluar dan cek nomor. Fitur chatbot inbound memerlukan webhook resmi dari penyedia ApiWa.
2. **Vercel Cron Jobs:** File `vercel.json` menjadwalkan `/api/v1/internal/scheduler/process-reminders` setiap 5 menit (`*/5 * * * *`). Pada paket **Vercel Hobby**, cron dibatasi 1x per hari — ubah jadwal atau gunakan Vercel Pro / Google Cloud Scheduler / cron eksternal yang memanggil endpoint `POST` dengan header `x-scheduler-secret`.
3. **Google Gemini API:** Ambil API key di [Google AI Studio](https://aistudio.google.com/app/apikey) lalu isi `GEMINI_API_KEY`, `GEMINI_MODEL_ID`, dan `GEMINI_FALLBACK_MODELS` di `.env.local` / Vercel.
4. **Google OAuth:** Daftarkan `GOOGLE_REDIRECT_URI` (mis. `https://domain-anda.vercel.app/api/v1/integrations/google/callback`) di Google Cloud Console → OAuth 2.0 Client IDs.
5. **Firebase Spark vs Blaze:** Firestore Admin SDK & Auth bekerja di paket Spark dengan batas kuota harian. Periksa kebutuhan penyimpanan & trafik sebelum membuka akses publik skala besar.
6. **FCM Web Push (VAPID):** Buka Firebase Console → Project Settings → Cloud Messaging → Web Push certificates, lalu isi `NEXT_PUBLIC_FIREBASE_VAPID_KEY` di `.env.local` / Vercel. Web Push wajib berjalan di HTTPS (atau `localhost` saat pengembangan). Pada iOS, pengguna harus memasang TEMAN ke layar utama melalui Safari (iOS 16.4+) terlebih dahulu sebelum mengaktifkan notifikasi.
