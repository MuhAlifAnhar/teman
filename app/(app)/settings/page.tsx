"use client";

import Link from "next/link";
import {
  Bell,
  BellRing,
  CalendarDays,
  ChevronRight,
  MessageCircle,
  PlugZap,
  UserCircle2,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/empty-state";

const ITEMS = [
  {
    href: "/settings/profile",
    title: "Profil & Akun",
    description: "Nama, lokasi perangkat (GPS/manual), zona waktu otomatis, nomor telepon, kuota, dan hapus akun.",
    icon: UserCircle2,
  },
  {
    href: "/settings/notifications",
    title: "Notifikasi & Push Perangkat",
    description: "Izin Web Push FCM, multi-device, kategori notifikasi, jam tenang, dan test notification.",
    icon: Bell,
  },
  {
    href: "/settings/reminders",
    title: "Pengaturan Pengingat",
    description: "Interval default (3 hari–30 menit), pengingat kustom, deduplikasi, dan jam tenang.",
    icon: BellRing,
  },
  {
    href: "/settings/whatsapp",
    title: "Integrasi WhatsApp (ApiWa)",
    description: "Hubungkan nomor WhatsApp, cek validitas nomor, dan kirim pesan uji.",
    icon: MessageCircle,
  },
  {
    href: "/settings/google-calendar",
    title: "Google Calendar & Meet",
    description: "OAuth Google, sinkronisasi dua arah, strategi konflik, dan Google Meet opsional.",
    icon: CalendarDays,
  },
  {
    href: "/settings/integrations",
    title: "Ringkasan Semua Integrasi",
    description: "Status koneksi server & akun untuk WhatsApp, Google Calendar, dan Gemini AI.",
    icon: PlugZap,
  },
];

export default function SettingsHubPage() {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Pengaturan"
        description="Kelola profil, jadwal pengingat, dan integrasi layanan eksternal Anda."
      />
      <div className="grid gap-3.5 md:grid-cols-2">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href}>
              <Card className="p-5 flex items-center gap-4 transition hover:border-indigo-200 hover:shadow-sm">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{item.description}</p>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
