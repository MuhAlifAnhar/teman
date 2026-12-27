"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { sendEmailVerification } from "firebase/auth";
import { toast } from "sonner";
import {
  Bell,
  Calendar,
  CheckSquare,
  FolderKanban,
  LayoutDashboard,
  ListTodo,
  LogOut,
  MailWarning,
  Plus,
  Settings,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import { useAuth } from "@/components/providers/auth-provider";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Button } from "@/components/ui/button";
import { FirebaseConfigNotice } from "@/components/shared/config-notice";
import { TemanHelpChatbot } from "@/components/chat/teman-help-chatbot";
import { IntegrationReminderModal } from "@/components/shared/integration-reminder-modal";
import { LocationPermissionPrompt } from "@/components/shared/location-permission-prompt";
import { cn, getInitials } from "@/lib/utils";
import { getTimezoneAbbr } from "@/lib/datetime";

const SIDEBAR_NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/activities", label: "Aktivitas", icon: ListTodo },
  { href: "/calendar", label: "Kalender", icon: Calendar },
  { href: "/checklists", label: "Checklist", icon: CheckSquare },
  { href: "/projects", label: "Proyek", icon: FolderKanban },
  { href: "/assistant", label: "AI Assistant", icon: Sparkles },
  { href: "/notifications", label: "Notifikasi", icon: Bell },
  { href: "/settings", label: "Pengaturan", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    firebaseUser,
    profile,
    preferences,
    loading,
    configured,
    missingKeys,
    error,
    refreshProfile,
    signOut,
  } = useAuth();
  const [sendingVerify, setSendingVerify] = React.useState(false);

  React.useEffect(() => {
    if (!loading && configured && !firebaseUser) {
      router.replace(`/login?next=${encodeURIComponent(pathname || "/dashboard")}`);
    }
  }, [loading, configured, firebaseUser, router, pathname]);

  if (!configured) {
    return <FirebaseConfigNotice missingKeys={missingKeys} />;
  }

  if (loading || !firebaseUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 rounded-full border-2 border-indigo-200 border-t-indigo-600 animate-spin" />
          <p className="text-sm text-slate-500">Memuat ruang kerja TEMAN…</p>
        </div>
      </div>
    );
  }

  const isAdmin = Boolean(profile?.isAdmin);
  const timezone = preferences?.timezone || profile?.timezone || "Asia/Makassar";

  const handleResendVerification = async () => {
    try {
      setSendingVerify(true);
      await sendEmailVerification(firebaseUser);
      toast.success("Email verifikasi telah dikirim. Periksa kotak masuk Anda.");
    } catch {
      toast.error("Gagal mengirim email verifikasi. Coba beberapa saat lagi.");
    } finally {
      setSendingVerify(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    toast.success("Berhasil keluar dari akun.");
    router.replace("/login");
  };

  return (
    <div className="min-h-screen bg-slate-50/80 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-slate-200/80 bg-white z-30">
        <div className="flex h-16 items-center px-5 border-b border-slate-100">
          <Link href="/dashboard">
            <BrandLogo />
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {SIDEBAR_NAV.map((item) => {
            const active =
              pathname === item.href ||
              (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                )}
              >
                <Icon
                  className={cn(
                    "h-4.5 w-4.5 shrink-0",
                    active ? "text-indigo-600" : "text-slate-400"
                  )}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}

          {isAdmin && (
            <div className="pt-3 mt-3 border-t border-slate-100">
              <Link
                href="/admin"
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  pathname.startsWith("/admin")
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                )}
              >
                <ShieldCheck
                  className={cn(
                    "h-4.5 w-4.5 shrink-0",
                    pathname.startsWith("/admin") ? "text-indigo-600" : "text-slate-400"
                  )}
                />
                <span>Admin Panel</span>
              </Link>
            </div>
          )}
        </nav>

        <div className="p-3 border-t border-slate-100 space-y-2">
          <Link
            href="/settings/profile"
            className="flex items-center gap-2.5 rounded-xl p-2 hover:bg-slate-50 transition"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
              {getInitials(profile?.name, firebaseUser.email ?? undefined)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900">
                {profile?.name || firebaseUser.displayName || "Pengguna"}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {profile?.plan === "premium" ? "Paket Premium" : "Paket Gratis"} ·{" "}
                {getTimezoneAbbr(timezone)}
              </p>
              {profile?.locationLabel && (
                <p className="truncate text-[10px] text-indigo-600 font-medium mt-0.5">
                  {profile.locationLabel}
                </p>
              )}
            </div>
          </Link>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleSignOut}
            className="w-full justify-start text-slate-500 hover:text-red-600 hover:bg-red-50"
          >
            <LogOut className="h-4 w-4" />
            Keluar
          </Button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Top Mobile Header */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200/80 bg-white/95 backdrop-blur px-4 lg:hidden">
          <Link href="/dashboard">
            <BrandLogo />
          </Link>
          <div className="flex items-center gap-1.5">
            <Link
              href="/notifications"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              aria-label="Notifikasi"
            >
              <Bell className="h-4.5 w-4.5" />
            </Link>
            <Link
              href="/assistant"
              className="rounded-lg p-2 text-indigo-600 hover:bg-indigo-50"
              aria-label="AI Assistant"
            >
              <Sparkles className="h-4.5 w-4.5" />
            </Link>
          </div>
        </header>

        {/* Backend error / email verification banner */}
        {error && (
          <div className="mx-4 mt-4 lg:mx-8 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
            <span>{error}</span>
            <Button variant="outline" size="sm" onClick={refreshProfile}>
              Coba Lagi
            </Button>
          </div>
        )}

        {!firebaseUser.emailVerified && (
          <div className="mx-4 mt-4 lg:mx-8 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
            <span className="flex items-center gap-2">
              <MailWarning className="h-4 w-4 shrink-0 text-amber-600" />
              Email Anda belum diverifikasi. Verifikasi email untuk keamanan akun yang optimal.
            </span>
            <Button
              variant="outline"
              size="sm"
              loading={sendingVerify}
              onClick={handleResendVerification}
            >
              Kirim Ulang Verifikasi
            </Button>
          </div>
        )}

        <LocationPermissionPrompt />

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 py-5 sm:px-6 lg:px-8 lg:py-7 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Non-blocking integration setup reminder popup */}
      <IntegrationReminderModal />

      {/* Floating Help Chatbot */}
      <TemanHelpChatbot />

      {/* Mobile Bottom Navigation (sesuai PRD 5.3) */}
      <nav className="fixed bottom-0 inset-x-0 z-30 flex h-16 items-center justify-around border-t border-slate-200 bg-white/95 backdrop-blur px-2 lg:hidden">
        <Link
          href="/dashboard"
          className={cn(
            "flex flex-col items-center gap-0.5 text-[10px] font-medium px-2 py-1",
            pathname === "/dashboard" ? "text-indigo-600" : "text-slate-500"
          )}
        >
          <LayoutDashboard className="h-5 w-5" />
          <span>Beranda</span>
        </Link>
        <Link
          href="/calendar"
          className={cn(
            "flex flex-col items-center gap-0.5 text-[10px] font-medium px-2 py-1",
            pathname.startsWith("/calendar") ? "text-indigo-600" : "text-slate-500"
          )}
        >
          <Calendar className="h-5 w-5" />
          <span>Kalender</span>
        </Link>
        <Link
          href="/activities?new=1"
          className="flex h-11 w-11 -mt-5 items-center justify-center rounded-full bg-indigo-600 text-white shadow-lg shadow-indigo-600/30 active:scale-95 transition"
          aria-label="Tambah Aktivitas"
        >
          <Plus className="h-5 w-5" />
        </Link>
        <Link
          href="/projects"
          className={cn(
            "flex flex-col items-center gap-0.5 text-[10px] font-medium px-2 py-1",
            pathname.startsWith("/projects") ? "text-indigo-600" : "text-slate-500"
          )}
        >
          <FolderKanban className="h-5 w-5" />
          <span>Proyek</span>
        </Link>
        <Link
          href="/settings/profile"
          className={cn(
            "flex flex-col items-center gap-0.5 text-[10px] font-medium px-2 py-1",
            pathname.startsWith("/settings") ? "text-indigo-600" : "text-slate-500"
          )}
        >
          <User className="h-5 w-5" />
          <span>Profil</span>
        </Link>
      </nav>
    </div>
  );
}
