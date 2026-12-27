"use client";

import Link from "next/link";
import { AlertTriangle, FileCode2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BrandLogo } from "@/components/ui/brand-logo";

export function FirebaseConfigNotice({ missingKeys }: { missingKeys: string[] }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <div className="mb-3">
            <BrandLogo />
          </div>
          <div className="flex items-center gap-2 text-amber-700">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <CardTitle className="text-lg">Konfigurasi Firebase Diperlukan</CardTitle>
          </div>
          <CardDescription>
            TEMAN berjalan dalam mode integrasi asli penuh (tanpa data demo). Isi environment
            variable berikut di file <code className="rounded bg-slate-100 px-1 py-0.5 text-xs text-slate-800">.env.local</code>{" "}
            atau dashboard Vercel agar autentikasi dan database dapat digunakan.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-amber-900">
              <FileCode2 className="h-3.5 w-3.5" />
              Environment variable client yang belum terisi:
            </p>
            <ul className="space-y-1 font-mono text-xs text-amber-800">
              {missingKeys.map((k) => (
                <li key={k}>• {k}</li>
              ))}
            </ul>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Lihat daftar lengkap variabel server (Firebase Admin, WhatsApp ApiWa, Hugging Face,
            Google Calendar OAuth, Enkripsi &amp; Scheduler Secret) di file{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 text-slate-800">.env.example</code>.
            Setelah menambahkan variabel, restart server pengembangan.
          </p>
          <div className="pt-1">
            <Link
              href="/"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              ← Kembali ke beranda
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
