"use client";

import * as React from "react";
import Link from "next/link";
import { sendPasswordResetEmail } from "firebase/auth";
import { toast } from "sonner";
import { CheckCircle2 } from "lucide-react";
import { useAuth } from "@/components/providers/auth-provider";
import { FirebaseConfigNotice } from "@/components/shared/config-notice";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getFirebaseClientAuth } from "@/lib/firebase/client";

export default function ForgotPasswordPage() {
  const { configured, missingKeys } = useAuth();
  const [email, setEmail] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [sent, setSent] = React.useState(false);

  if (!configured) {
    return <FirebaseConfigNotice missingKeys={missingKeys} />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await sendPasswordResetEmail(getFirebaseClientAuth(), email.trim());
      setSent(true);
      toast.success("Tautan reset kata sandi telah dikirim.");
    } catch {
      toast.error("Gagal mengirim email reset. Pastikan email sudah benar.");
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
            <CardTitle className="text-xl">Lupa Kata Sandi</CardTitle>
            <CardDescription>
              Kami akan mengirimkan tautan pemulihan kata sandi ke email akun Anda.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {sent ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center space-y-2">
                <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto" />
                <p className="text-sm font-semibold text-emerald-900">
                  Email terkirim
                </p>
                <p className="text-xs text-emerald-800">
                  Periksa kotak masuk (atau spam) <strong>{email}</strong> untuk mengatur ulang kata sandi Anda.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email Terdaftar</Label>
                  <Input
                    id="email"
                    type="email"
                    required
                    placeholder="nama@domain.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <Button type="submit" className="w-full" loading={submitting}>
                  Kirim Tautan Reset
                </Button>
              </form>
            )}
            <p className="mt-5 text-center text-xs text-slate-500">
              <Link
                href="/login"
                className="font-semibold text-indigo-600 hover:text-indigo-700"
              >
                ← Kembali ke halaman masuk
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
