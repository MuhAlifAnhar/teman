"use client";

import * as React from "react";
import Link from "next/link";
import { Bell, MessageCircle, RefreshCw, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/empty-state";
import { NativeSelect } from "@/components/ui/native-select";
import { apiFetch } from "@/lib/api/client";
import { formatIndonesianDateTime } from "@/lib/datetime";
import type {
  NotificationLog,
  PaginatedResponse,
  PushNotificationLog,
} from "@/lib/types";
import { cn } from "@/lib/utils";

type LogTab = "whatsapp" | "push";

export default function NotificationsPage() {
  const { profile, preferences } = useAuth();
  const tz = preferences?.timezone || profile?.timezone || "Asia/Makassar";

  const [tab, setTab] = React.useState<LogTab>("whatsapp");

  // WhatsApp / channel logs
  const [items, setItems] = React.useState<NotificationLog[]>([]);
  const [status, setStatus] = React.useState("all");
  const [nextCursor, setNextCursor] = React.useState<string | null>(null);
  const [hasMore, setHasMore] = React.useState(false);

  // Push FCM logs
  const [pushItems, setPushItems] = React.useState<PushNotificationLog[]>([]);
  const [pushNextCursor, setPushNextCursor] = React.useState<string | null>(null);
  const [pushHasMore, setPushHasMore] = React.useState(false);

  const [loading, setLoading] = React.useState(true);
  const [loadingMore, setLoadingMore] = React.useState(false);

  const loadWhatsapp = React.useCallback(
    async (cursor?: string | null) => {
      try {
        if (cursor) setLoadingMore(true);
        else setLoading(true);
        const params = new URLSearchParams({ limit: "30" });
        if (status !== "all") params.set("status", status);
        if (cursor) params.set("cursor", cursor);
        const res = await apiFetch<PaginatedResponse<NotificationLog>>(
          `/api/v1/notifications?${params.toString()}`
        );
        setItems((prev) => (cursor ? [...prev, ...res.items] : res.items));
        setNextCursor(res.nextCursor);
        setHasMore(res.hasMore);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Gagal memuat riwayat notifikasi."
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [status]
  );

  const loadPush = React.useCallback(async (cursor?: string | null) => {
    try {
      if (cursor) setLoadingMore(true);
      else setLoading(true);
      const params = new URLSearchParams({ limit: "30" });
      if (cursor) params.set("cursor", cursor);
      const res = await apiFetch<PaginatedResponse<PushNotificationLog>>(
        `/api/v1/notifications/push-logs?${params.toString()}`
      );
      setPushItems((prev) => (cursor ? [...prev, ...res.items] : res.items));
      setPushNextCursor(res.nextCursor);
      setPushHasMore(res.hasMore);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal memuat log push notification."
      );
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  React.useEffect(() => {
    if (tab === "whatsapp") loadWhatsapp(null);
    else loadPush(null);
  }, [tab, loadWhatsapp, loadPush]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Riwayat Notifikasi"
        description="Log pengiriman WhatsApp ApiWa dan Web Push Notification (FCM) per perangkat."
        actions={
          <>
            {tab === "whatsapp" && (
              <NativeSelect
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-40"
              >
                <option value="all">Semua Status</option>
                <option value="sent">Terkirim</option>
                <option value="failed">Gagal</option>
                <option value="skipped">Dilewati</option>
              </NativeSelect>
            )}
            <Button variant="outline" size="sm" asChild>
              <Link href="/settings/notifications">Atur Notifikasi</Link>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => (tab === "whatsapp" ? loadWhatsapp(null) : loadPush(null))}
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
              Muat Ulang
            </Button>
          </>
        }
      />

      {/* Tab selector */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 gap-1">
        <button
          type="button"
          onClick={() => setTab("whatsapp")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition cursor-pointer",
            tab === "whatsapp"
              ? "bg-indigo-600 text-white"
              : "text-slate-600 hover:bg-slate-50"
          )}
        >
          <MessageCircle className="h-3.5 w-3.5" />
          WhatsApp &amp; Kanal Lain
        </button>
        <button
          type="button"
          onClick={() => setTab("push")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition cursor-pointer",
            tab === "push"
              ? "bg-blue-600 text-white"
              : "text-slate-600 hover:bg-slate-50"
          )}
        >
          <Smartphone className="h-3.5 w-3.5" />
          Push Notification (FCM)
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="h-7 w-7 rounded-full border-2 border-indigo-200 border-t-indigo-600 animate-spin" />
        </div>
      ) : tab === "whatsapp" ? (
        items.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="Belum ada riwayat notifikasi WhatsApp"
            description="Pesan pengingat dan pesan uji WhatsApp akan tercatat di sini."
          />
        ) : (
          <div className="space-y-3">
            {items.map((log) => (
              <Card key={log.id} className="p-4 sm:p-5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        log.status === "sent"
                          ? "success"
                          : log.status === "failed"
                            ? "danger"
                            : "secondary"
                      }
                    >
                      {log.status === "sent"
                        ? "Terkirim"
                        : log.status === "failed"
                          ? "Gagal"
                          : "Dilewati"}
                    </Badge>
                    <Badge variant="outline">{log.channel.toUpperCase()}</Badge>
                    <span className="text-xs text-slate-500">
                      Tujuan: {log.recipientMasked}
                    </span>
                  </div>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {formatIndonesianDateTime(log.sentAt, tz)}
                  </span>
                </div>
                <pre className="whitespace-pre-wrap rounded-xl bg-slate-50 border border-slate-200/70 p-3 font-sans text-xs text-slate-700 leading-relaxed">
                  {log.message}
                </pre>
                {log.errorMessage && (
                  <p className="text-xs text-red-600">Error: {log.errorMessage}</p>
                )}
              </Card>
            ))}
            {hasMore && (
              <div className="flex justify-center">
                <Button
                  variant="outline"
                  loading={loadingMore}
                  onClick={() => loadWhatsapp(nextCursor)}
                >
                  Muat Lebih Banyak
                </Button>
              </div>
            )}
          </div>
        )
      ) : pushItems.length === 0 ? (
        <EmptyState
          icon={Smartphone}
          title="Belum ada log push notification"
          description="Aktifkan notifikasi perangkat di Pengaturan → Notifikasi dan coba kirim Test Notification."
          action={
            <Button variant="outline" asChild>
              <Link href="/settings/notifications">Buka Pengaturan Push</Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {pushItems.map((log) => (
            <Card key={log.id} className="p-4 sm:p-5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={
                      log.status === "sent"
                        ? "success"
                        : log.status === "invalid_token"
                          ? "warning"
                          : log.status === "failed"
                            ? "danger"
                            : "secondary"
                    }
                  >
                    {log.status === "sent"
                      ? "Terkirim"
                      : log.status === "invalid_token"
                        ? "Token Kedaluwarsa"
                        : log.status === "failed"
                          ? "Gagal"
                          : "Dilewati"}
                  </Badge>
                  {log.category && <Badge variant="outline">{log.category}</Badge>}
                  <span className="text-[11px] font-mono text-slate-500">
                    device:{log.deviceId.slice(0, 8)}
                  </span>
                </div>
                <span className="text-xs text-slate-500 tabular-nums">
                  {formatIndonesianDateTime(log.sentAt, tz)}
                </span>
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">{log.title}</p>
                <p className="text-xs text-slate-600 mt-0.5">{log.body}</p>
              </div>
              {log.activityId && (
                <Link
                  href={`/activities/${log.activityId}`}
                  className="inline-block text-xs font-medium text-indigo-600 hover:underline"
                >
                  Buka aktivitas terkait →
                </Link>
              )}
              {log.errorMessage && (
                <p className="text-xs text-red-600">Error: {log.errorMessage}</p>
              )}
            </Card>
          ))}
          {pushHasMore && (
            <div className="flex justify-center">
              <Button
                variant="outline"
                loading={loadingMore}
                onClick={() => loadPush(pushNextCursor)}
              >
                Muat Lebih Banyak
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
