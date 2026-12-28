"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  updateProfile,
} from "firebase/auth";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { FirebaseConfigNotice } from "@/components/shared/config-notice";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AutoTimezoneField } from "@/components/shared/auto-timezone-field";
import { DEFAULT_TIMEZONE } from "@/lib/constants";
import {
  detectBrowserTimezone,
  detectTimezoneFromLiveLocation,
  formatCoordsLabel,
} from "@/lib/location";
import { getFirebaseClientAuth } from "@/lib/firebase/client";
import { apiFetch } from "@/lib/api/client";

export default function RegisterPage() {
  const router = useRouter();
  const { configured, missingKeys, refreshProfile } = useAuth();
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [phone, setPhone] = React.useState("");
  const [timezone, setTimezone] = React.useState<string>(DEFAULT_TIMEZONE);
  const [tzSource, setTzSource] = React.useState<"gps" | "device">("device");
  const [detectingTz, setDetectingTz] = React.useState(true);
  const [detectedCoords, setDetectedCoords] = React.useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  // Zona waktu otomatis dari live location (GPS), fallback ke zona waktu perangkat
  const runTimezoneDetection = React.useCallback(async () => {
    setDetectingTz(true);
    setTimezone(detectBrowserTimezone());
    const result = await detectTimezoneFromLiveLocation();
    setTimezone(result.timezone);
    setTzSource(result.source);
    setDetectedCoords(
      result.coords ? { lat: result.coords.lat, lng: result.coords.lng } : null
    );
    setDetectingTz(false);
  }, []);

  React.useEffect(() => {
    runTimezoneDetection();
  }, [runTimezoneDetection]);

  if (!configured) {
    return <FirebaseConfigNotice missingKeys={missingKeys} />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      toast.error("Kata sandi minimal 6 karakter.");
      return;
    }
    setSubmitting(true);
    try {
      const cred = await createUserWithEmailAndPassword(
        getFirebaseClientAuth(),
        email.trim(),
        password
      );
      await updateProfile(cred.user, { displayName: name.trim() });
      await sendEmailVerification(cred.user).catch(() => {});

      // Simpan profil awal + zona waktu & lokasi otomatis (live location)
      let finalTimezone = timezone;
      const locationPayload: Record<string, unknown> = {};
      if (detectedCoords) {
        let label = formatCoordsLabel(detectedCoords.lat, detectedCoords.lng);
        try {
          const rev = await apiFetch<{ label: string; timezone: string }>(
            "/api/v1/location/reverse",
            {
              method: "POST",
              body: JSON.stringify(detectedCoords),
            }
          );
          if (rev.label) label = rev.label;
          if (rev.timezone) finalTimezone = rev.timezone;
        } catch {
          // Tetap gunakan hasil deteksi koordinat
        }
        Object.assign(locationPayload, {
          locationLabel: label,
          locationLat: detectedCoords.lat,
          locationLng: detectedCoords.lng,
          locationSource: "gps",
        });
      }

      await apiFetch("/api/v1/users/me", {
        method: "PATCH",
        body: JSON.stringify({
          name: name.trim(),
          timezone: finalTimezone,
          phoneNumber: phone.trim() || null,
          ...locationPayload,
        }),
      }).catch(() => {});

      await refreshProfile();
      toast.success("Akun berhasil dibuat! Cek email Anda untuk verifikasi.");
      router.replace("/dashboard");
    } catch (err: unknown) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code: string }).code)
          : "";
      if (code === "auth/email-already-in-use") {
        toast.error("Email sudah terdaftar. Silakan masuk.");
      } else if (code === "auth/weak-password") {
        toast.error("Kata sandi terlalu lemah. Gunakan minimal 6 karakter.");
      } else {
        toast.error("Gagal mendaftarkan akun. Silakan coba lagi.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <Link href="/">
            <BrandLogo />
          </Link>
        </div>
        <Card>
          <CardHeader className="text-center">
            <CardTitle className="text-xl">Daftar Akun TEMAN</CardTitle>
            <CardDescription>
              Mulai persiapkan setiap aktivitas Anda secara terstruktur dan gratis.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="name">Nama Lengkap</Label>
                <Input
                  id="name"
                  required
                  placeholder="Contoh: Budi Santoso"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="nama@domain.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">Kata Sandi</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    placeholder="Minimal 6 karakter"
                    className="pr-10"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Sembunyikan kata sandi" : "Lihat kata sandi"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700 transition cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="phone">Nomor WhatsApp (Opsional)</Label>
                <Input
                  id="phone"
                  type="tel"
                  placeholder="0812xxxxxxxx"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Zona Waktu</Label>
                <AutoTimezoneField
                  timezone={timezone}
                  source={tzSource}
                  detecting={detectingTz}
                  onRedetect={runTimezoneDetection}
                />
              </div>
              <Button type="submit" className="w-full mt-2" loading={submitting}>
                Buat Akun
              </Button>
            </form>
            <p className="mt-5 text-center text-xs text-slate-500">
              Sudah memiliki akun?{" "}
              <Link
                href="/login"
                className="font-semibold text-indigo-600 hover:text-indigo-700"
              >
                Masuk di sini
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
