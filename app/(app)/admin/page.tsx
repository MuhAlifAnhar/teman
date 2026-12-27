"use client";

import * as React from "react";
import { RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/empty-state";
import { apiFetch } from "@/lib/api/client";
import { formatIndonesianDateTime } from "@/lib/datetime";
import type { AdminOverviewStats, UserPlan } from "@/lib/types";
import { cn } from "@/lib/utils";

interface AdminUserRow {
  uid: string;
  name: string;
  email: string;
  plan: UserPlan;
  timezone: string;
  whatsappConnected: boolean;
  createdAt: string;
  usage: {
    activitiesCount: number;
    whatsappSentCount: number;
    aiRequestsCount: number;
    googleSyncCount: number;
  };
}

export default function AdminDashboardPage() {
  const { profile } = useAuth();
  const [overview, setOverview] = React.useState<AdminOverviewStats | null>(null);
  const [users, setUsers] = React.useState<AdminUserRow[]>([]);
  const [month, setMonth] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [forbidden, setForbidden] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      setLoading(true);
      setForbidden(false);
      const [ov, us] = await Promise.all([
        apiFetch<AdminOverviewStats>("/api/v1/admin/overview"),
        apiFetch<{ items: AdminUserRow[]; month: string }>("/api/v1/admin/users"),
      ]);
      setOverview(ov);
      setUsers(us.items);
      setMonth(us.month);
    } catch (err: unknown) {
      const status =
        err && typeof err === "object" && "status" in err
          ? Number((err as { status: number }).status)
          : 0;
      if (status === 403) setForbidden(true);
      else
        toast.error(
          err instanceof Error ? err.message : "Gagal memuat dashboard admin."
        );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleTogglePlan = async (user: AdminUserRow) => {
    const nextPlan: UserPlan = user.plan === "premium" ? "free" : "premium";
    try {
      await apiFetch(`/api/v1/admin/users/${user.uid}`, {
        method: "PATCH",
        body: JSON.stringify({ plan: nextPlan }),
      });
      setUsers((prev) =>
        prev.map((u) => (u.uid === user.uid ? { ...u, plan: nextPlan } : u))
      );
      toast.success(`Paket ${user.email} diubah ke ${nextPlan.toUpperCase()}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui paket.");
    }
  };

  if (forbidden || (profile && !profile.isAdmin)) {
    return (
      <Card className="max-w-lg mx-auto my-12 p-6 text-center space-y-3">
        <ShieldAlert className="h-10 w-10 text-red-500 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900">Akses Admin Ditolak</h2>
        <p className="text-sm text-slate-500">
          Halaman ini hanya dapat diakses oleh akun dengan custom claim{" "}
          <code className="bg-slate-100 px-1 rounded">admin: true</code> atau UID yang
          terdaftar pada environment variable{" "}
          <code className="bg-slate-100 px-1 rounded">ADMIN_UIDS</code>.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Dashboard"
        description="Monitoring sistem agregat, kesehatan pengiriman notifikasi, kuota, dan paket pengguna."
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            Muat Ulang
          </Button>
        }
      />

      <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 flex items-center gap-2.5 text-xs text-indigo-900">
        <ShieldCheck className="h-4 w-4 text-indigo-600 shrink-0" />
        <span>
          <strong>Prinsip Privasi PRD:</strong> Dashboard admin hanya membaca statistik
          agregat dan metadata kegagalan tersanitasi — tidak membaca isi aktivitas pribadi pengguna.
        </span>
      </div>

      {overview && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <Card className="p-4 sm:p-5">
              <p className="text-xs text-slate-500">Total Pengguna</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                {overview.totalUsers}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {overview.activeUsersLast30Days} aktif (30 hari)
              </p>
            </Card>
            <Card className="p-4 sm:p-5">
              <p className="text-xs text-slate-500">Total Aktivitas (Agregat)</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                {overview.totalActivitiesCount}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {overview.totalProjectsCount} proyek
              </p>
            </Card>
            <Card className="p-4 sm:p-5">
              <p className="text-xs text-slate-500">Notifikasi Terkirim / Gagal</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                <span className="text-emerald-600">{overview.notifications.sent}</span> /{" "}
                <span className="text-red-600">{overview.notifications.failed}</span>
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {overview.notifications.pendingReminders} pending reminder
              </p>
            </Card>
            <Card className="p-4 sm:p-5">
              <p className="text-xs text-slate-500">Penggunaan Bulan Ini</p>
              <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                WA {overview.whatsappSentCurrentMonth} · AI {overview.aiRequestsCurrentMonth}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Google Sync: {overview.googleSyncCurrentMonth}
              </p>
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Status Konfigurasi Server</CardTitle>
                <CardDescription>
                  Hanya menampilkan status terisi/belum (tanpa membocorkan nilai secret).
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-2.5 text-xs">
                {Object.entries(overview.systemEnvStatus).map(([k, ok]) => (
                  <div
                    key={k}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2"
                  >
                    <span className="font-mono text-[11px] text-slate-700">{k}</span>
                    <Badge variant={ok ? "success" : "danger"}>
                      {ok ? "Siap" : "Kosong"}
                    </Badge>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Kegagalan Pengiriman Terbaru</CardTitle>
                <CardDescription>ID pengguna disamarkan untuk privasi.</CardDescription>
              </CardHeader>
              <CardContent>
                {overview.recentDeliveryFailures.length === 0 ? (
                  <p className="py-6 text-center text-xs text-emerald-700">
                    Tidak ada kegagalan pengiriman tercatat.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {overview.recentDeliveryFailures.map((f) => (
                      <div
                        key={f.id}
                        className="rounded-lg border border-red-200/80 bg-red-50/40 p-2.5 text-xs space-y-0.5"
                      >
                        <div className="flex justify-between gap-2">
                          <span className="font-semibold text-red-900">
                            {f.channel.toUpperCase()} · {f.userIdMasked}
                          </span>
                          <span className="text-[11px] text-red-700 tabular-nums">
                            {formatIndonesianDateTime(f.sentAt)}
                          </span>
                        </div>
                        <p className="text-red-700">{f.errorMessage || "Gagal kirim"}</p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Kelola Paket Pengguna</CardTitle>
          <CardDescription>
            Monitoring pemakaian kuota bulan {month || "-"} dan manajemen paket Freemium.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-3 font-medium">Pengguna</th>
                <th className="py-2.5 px-3 font-medium">Paket</th>
                <th className="py-2.5 px-3 font-medium">WA</th>
                <th className="py-2.5 px-3 font-medium">Aktivitas</th>
                <th className="py-2.5 px-3 font-medium">AI</th>
                <th className="py-2.5 px-3 font-medium">WA Sent</th>
                <th className="py-2.5 pl-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.uid}>
                  <td className="py-3 pr-3">
                    <p className="font-semibold text-slate-900">{u.name}</p>
                    <p className="text-[11px] text-slate-500">{u.email}</p>
                  </td>
                  <td className="py-3 px-3">
                    <Badge variant={u.plan === "premium" ? "default" : "secondary"}>
                      {u.plan === "premium" ? "Premium" : "Gratis"}
                    </Badge>
                  </td>
                  <td className="py-3 px-3">
                    <Badge variant={u.whatsappConnected ? "success" : "outline"}>
                      {u.whatsappConnected ? "Terhubung" : "Belum"}
                    </Badge>
                  </td>
                  <td className="py-3 px-3 tabular-nums">{u.usage.activitiesCount}</td>
                  <td className="py-3 px-3 tabular-nums">{u.usage.aiRequestsCount}</td>
                  <td className="py-3 px-3 tabular-nums">{u.usage.whatsappSentCount}</td>
                  <td className="py-3 pl-3 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleTogglePlan(u)}
                    >
                      Ubah ke {u.plan === "premium" ? "Gratis" : "Premium"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
