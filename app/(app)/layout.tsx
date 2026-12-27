import { Suspense } from "react";
import { AppShell } from "@/components/layout/app-shell";

export const instant = false;

function AppLoadingFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 rounded-full border-2 border-indigo-200 border-t-indigo-600 animate-spin" />
        <p className="text-sm text-slate-500">Memuat ruang kerja TEMAN…</p>
      </div>
    </div>
  );
}

export default function AppGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<AppLoadingFallback />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
