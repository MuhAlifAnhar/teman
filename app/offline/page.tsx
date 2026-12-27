"use client";

import Link from "next/link";
import { RefreshCw, WifiOff } from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function OfflinePage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12">
      <Card className="w-full max-w-md text-center">
        <CardHeader className="items-center">
          <div className="mb-2">
            <BrandLogo />
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 mb-2">
            <WifiOff className="h-6 w-6" />
          </div>
          <CardTitle className="text-xl">Anda Sedang Offline</CardTitle>
          <CardDescription>
            Koneksi internet tidak tersedia saat ini. Untuk melindungi data pribadi Anda,
            data aktivitas dan token tidak disimpan di cache offline.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col sm:flex-row justify-center gap-2">
          <Button onClick={() => window.location.reload()}>
            <RefreshCw className="h-4 w-4" />
            Muat Ulang
          </Button>
          <Button variant="outline" asChild>
            <Link href="/dashboard">Kembali ke Dashboard</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
