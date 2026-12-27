import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  FolderKanban,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";
import { APP_TAGLINE } from "@/lib/constants";

const SEGMENTS = [
  { role: "Guru & Dosen", need: "Jadwal mengajar, materi, perangkat pembelajaran & tugas kelas" },
  { role: "Pembina Ekstrakurikuler", need: "Jadwal latihan rutin, agenda kegiatan & daftar perlengkapan" },
  { role: "Freelancer", need: "Deadline klien, progres proyek & pengingat serah terima" },
  { role: "Mahasiswa", need: "Jadwal kuliah, rapat organisasi & tenggat tugas" },
  { role: "Panitia Event", need: "Technical meeting, rundown acara & checklist kesiapan" },
  { role: "Atlet & Esports", need: "Jadwal latihan, scrim, dan persiapan turnamen" },
  { role: "Pekerja Profesional", need: "Meeting harian, tindak lanjut & prioritas kerja" },
  { role: "Pengguna Umum", need: "Agenda pribadi dan pengingat penting tanpa terlewat" },
];

const REMINDER_STEPS = [
  { time: "H-3 Hari", note: "Persiapan awal" },
  { time: "H-2 Hari", note: "Cek kelengkapan" },
  { time: "H-1 Hari", note: "Persiapan akhir" },
  { time: "H-12 Jam", note: "Cek kesiapan" },
  { time: "H-6 Jam", note: "Pengingat rutin" },
  { time: "H-3 Jam", note: "Persiapan kegiatan" },
  { time: "H-1 Jam", note: "Pengingat segera" },
  { time: "H-30 Menit", note: "Pengingat terakhir" },
];

const FEATURES = [
  {
    icon: ClipboardCheck,
    title: "Smart Preparation Checklist",
    description:
      "Setiap aktivitas dapat memiliki daftar persiapan lengkap dengan persentase progres dan pengingat agar tidak ada materi atau perlengkapan yang tertinggal.",
  },
  {
    icon: BellRing,
    title: "Smart Reminder Engine",
    description:
      "Pengingat bertahap mulai 3 hari hingga 30 menit sebelumnya, lengkap dengan deduplikasi otomatis, jam tenang (quiet hours), retry & anti-kirim ganda.",
  },
  {
    icon: MessageCircle,
    title: "Notifikasi WhatsApp Otomatis",
    description:
      "Kirim rangkuman aktivitas, waktu lokal, lokasi, link meeting, hingga status checklist langsung ke WhatsApp Anda melalui ApiWa meskipun browser tertutup.",
  },
  {
    icon: Sparkles,
    title: "AI Assistant (Hugging Face)",
    description:
      "Ubah kalimat alami menjadi draf jadwal terstruktur, hasilkan checklist otomatis, susun Daily Briefing, dan dapatkan rekomendasi prioritas berbasis data asli.",
  },
  {
    icon: CalendarDays,
    title: "Sinkronisasi Google Calendar",
    description:
      "Hubungkan akun Google melalui OAuth 2.0 untuk sinkronisasi dua arah, deteksi konflik jadwal, dan pembuatan tautan Google Meet opsional.",
  },
  {
    icon: FolderKanban,
    title: "Manajemen Proyek & Multi-user",
    description:
      "Kelompokkan pekerjaan berdasarkan proyek dan klien dengan isolasi data penuh per akun Firebase UID serta Firestore Security Rules ketat.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/">
            <BrandLogo />
          </Link>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#fitur" className="hover:text-slate-900 transition">Fitur</a>
            <a href="#pengingat" className="hover:text-slate-900 transition">Smart Reminder</a>
            <a href="#pengguna" className="hover:text-slate-900 transition">Untuk Siapa</a>
            <a href="#paket" className="hover:text-slate-900 transition">Paket</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="inline-flex h-9 items-center rounded-lg px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
            >
              Masuk
            </Link>
            <Link
              href="/register"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white shadow-xs hover:bg-indigo-700 transition"
            >
              Mulai Gratis
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden bg-white border-b border-slate-200/70">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(79,70,229,0.09),transparent)] pointer-events-none" />
        <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24 lg:py-28">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
                <Sparkles className="h-3.5 w-3.5" />
                Task &amp; Event Management Assistant · Default WITA
              </div>
              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.15]">
                {APP_TAGLINE}
              </h1>
              <p className="max-w-2xl text-base sm:text-lg text-slate-600 leading-relaxed">
                TEMAN menyatukan manajemen jadwal, checklist persiapan, proyek, pengingat
                WhatsApp otomatis, Google Calendar, dan asisten AI dalam satu dashboard
                yang bersih, cepat, dan aman.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/register"
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-indigo-600 px-6 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 hover:bg-indigo-700 transition"
                >
                  Buat Akun Gratis
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/dashboard"
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-6 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  Buka Dashboard
                </Link>
              </div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Isolasi data per pengguna
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock3 className="h-4 w-4 text-indigo-600" />
                  Zona waktu Asia/Makassar (WITA)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-4 w-4 text-sky-600" />
                  Multi-user &amp; responsif
                </span>
              </div>
            </div>

            {/* Preview WhatsApp reminder card */}
            <div className="lg:col-span-5">
              <div className="rounded-3xl border border-slate-200/90 bg-slate-50/90 p-5 shadow-xl shadow-slate-200/50">
                <div className="flex items-center justify-between border-b border-slate-200/70 pb-3 mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600 text-white">
                      <MessageCircle className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-900">Contoh Pengingat WhatsApp</p>
                      <p className="text-[11px] text-slate-500">Dikirim otomatis oleh TEMAN</p>
                    </div>
                  </div>
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                    H-1 Hari
                  </span>
                </div>
                <div className="rounded-2xl bg-white p-4 text-xs sm:text-[13px] leading-relaxed text-slate-700 border border-slate-200/70 space-y-2.5">
                  <p>Halo! TEMAN mengingatkan aktivitas kamu.</p>
                  <p className="font-bold text-slate-900">📅 AKTIVITAS BESOK</p>
                  <div className="space-y-0.5">
                    <p><span className="text-slate-500">Nama:</span> <strong className="text-slate-900">Mengajar Backend XI RPL</strong></p>
                    <p><span className="text-slate-500">Waktu:</span> 08.00 WITA</p>
                    <p><span className="text-slate-500">Materi:</span> Express.js REST API</p>
                    <p><span className="text-slate-500">Lokasi:</span> SMK Telkom Makassar</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200/60 p-3 space-y-1">
                    <p className="font-semibold text-slate-900">📋 PERSIAPAN:</p>
                    <p className="text-amber-700">• Slide: Belum selesai.</p>
                    <p className="text-emerald-700">• Contoh kode: Sudah selesai.</p>
                    <p className="text-amber-700">• Latihan siswa: Belum selesai.</p>
                  </div>
                  <p className="text-slate-600">
                    Ada <strong>2 persiapan</strong> yang belum diselesaikan. Jangan lupa persiapkan kegiatanmu!
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Features */}
      <section id="fitur" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="max-w-2xl mb-10">
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            Fitur Terintegrasi
          </p>
          <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Satu platform untuk mengingat, mempersiapkan, dan menyelesaikan aktivitas.
          </h2>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="rounded-2xl border border-slate-200/80 bg-white p-6 transition hover:border-indigo-200 hover:shadow-md hover:shadow-indigo-100/40"
              >
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-base font-semibold text-slate-900">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {f.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Reminder Engine Timeline */}
      <section id="pengingat" className="bg-white border-y border-slate-200/70">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Smart Reminder Engine
            </p>
            <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Pengingat bertahap tanpa kirim ganda.
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600">
              Atur setiap interval, tambahkan pengingat kustom, aktifkan jam tenang, dan biarkan
              TEMAN menghitung ulang otomatis jika jadwal berubah.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {REMINDER_STEPS.map((s) => (
              <div
                key={s.time}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <p className="text-sm font-bold text-indigo-700 tabular-nums">{s.time}</p>
                <p className="mt-1 text-xs text-slate-600">{s.note}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Target Users */}
      <section id="pengguna" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="max-w-2xl mb-10">
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            Segmentasi Pengguna
          </p>
          <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Dirancang untuk berbagai peran dan kesibukan.
          </h2>
        </div>
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {SEGMENTS.map((seg) => (
            <div
              key={seg.role}
              className="rounded-2xl border border-slate-200/80 bg-white p-4"
            >
              <p className="text-sm font-semibold text-slate-900">{seg.role}</p>
              <p className="mt-1 text-xs text-slate-500 leading-relaxed">{seg.need}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Freemium */}
      <section id="paket" className="bg-white border-t border-slate-200/70">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="text-center max-w-xl mx-auto mb-10">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Model Freemium
            </p>
            <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Mulai gratis, berkembang sesuai kebutuhan.
            </h2>
          </div>
          <div className="grid gap-6 md:grid-cols-2 max-w-4xl mx-auto">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-6 space-y-4">
              <div>
                <p className="text-sm font-semibold text-slate-600">Paket Gratis</p>
                <p className="mt-1 text-3xl font-extrabold text-slate-900">Rp0</p>
                <p className="mt-1 text-xs text-slate-500">Aktif sekarang untuk seluruh pengguna baru</p>
              </div>
              <ul className="space-y-2 text-sm text-slate-700">
                {[
                  "Manajemen aktivitas, kalender & proyek",
                  "Checklist persiapan lengkap",
                  "Pengingat otomatis & WhatsApp (kuota bulanan)",
                  "AI Assistant Hugging Face (kuota bulanan)",
                  "Sinkronisasi Google Calendar OAuth",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <Link
                href="/register"
                className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 transition"
              >
                Daftar Gratis Sekarang
              </Link>
            </div>
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-6 space-y-4">
              <div>
                <p className="text-sm font-semibold text-indigo-700">Paket Premium (Mendatang)</p>
                <p className="mt-1 text-3xl font-extrabold text-slate-900">Segera Hadir</p>
                <p className="mt-1 text-xs text-slate-600">
                  Pembayaran akan diaktifkan setelah perhitungan biaya operasional selesai
                </p>
              </div>
              <ul className="space-y-2 text-sm text-slate-700">
                {[
                  "Kuota aktivitas, reminder & WhatsApp jauh lebih besar",
                  "Kuota AI Assistant & Daily Briefing prioritas",
                  "Pengingat kustom tanpa batas sesuai kebijakan wajar",
                  "Analitik produktivitas lanjutan",
                  "Dukungan prioritas",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-indigo-600 mt-0.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <Link
                href="/register"
                className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-indigo-200 bg-white text-sm font-semibold text-indigo-700 hover:bg-indigo-50 transition"
              >
                Gunakan Paket Gratis Dulu
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-3 px-4 py-6 sm:px-6 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <span className="font-bold text-slate-800">TEMAN v1.0</span>
            <span>·</span>
            <span>Task &amp; Event Management Assistant</span>
          </div>
          <p>&ldquo;Setiap aktivitas harus memiliki jadwal, setiap jadwal dapat memiliki persiapan.&rdquo;</p>
        </div>
      </footer>
    </div>
  );
}
