"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowRight,
  Loader2,
  MessageSquareText,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api/client";
import { cn } from "@/lib/utils";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  suggestedLinks?: Array<{ label: string; href: string }>;
}

const STARTER_QUESTIONS = [
  "Di mana mengatur pengingat WhatsApp?",
  "Cara menghubungkan Google Calendar & Meet?",
  "Bagaimana cara mengaktifkan notifikasi HP?",
  "Apa fungsi halaman AI Assistant?",
];

export function TemanHelpChatbot() {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [input, setInput] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const endRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, open, loading]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res = await apiFetch<{
        reply: string;
        suggestedLinks: Array<{ label: string; href: string }>;
      }>("/api/v1/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          message: trimmed,
          currentPath: pathname,
          history: messages.slice(-8).map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: res.reply,
          suggestedLinks: res.suggestedLinks,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          content:
            err instanceof Error
              ? err.message
              : "Maaf, saya sedang kesulitan menjawab. Coba lagi sebentar lagi.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  return (
    <div className="fixed bottom-20 right-4 lg:bottom-6 lg:right-6 top-auto left-auto z-50 flex flex-col items-end gap-3 pointer-events-none">
      {/* Floating Chat Panel */}
      {open && (
        <div
          className="pointer-events-auto flex w-[calc(100vw-2rem)] sm:w-[376px] flex-col rounded-2xl border border-slate-200/90 bg-white shadow-2xl shadow-slate-900/15 overflow-hidden"
          style={{ height: "min(68vh, 500px)" }}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 bg-indigo-600 px-4 py-3 text-white shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">Bantuan TEMAN</p>
                <p className="text-[11px] text-indigo-100 truncate">
                  Tanya fitur &amp; lokasi menu aplikasi
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  title="Mulai ulang percakapan"
                  className="rounded-lg p-1.5 text-indigo-100 hover:bg-white/15 hover:text-white transition cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup bantuan"
                className="rounded-lg p-1.5 text-indigo-100 hover:bg-white/15 hover:text-white transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/70">
            {messages.length === 0 ? (
              <div className="space-y-3">
                <div className="rounded-xl bg-white border border-slate-200/80 p-3 text-xs text-slate-600 leading-relaxed">
                  Halo! Saya asisten panduan <strong>TEMAN</strong>. Tanyakan apa saja tentang
                  fungsi fitur, cara setting, atau di mana letak menu yang Anda cari.
                </div>
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-slate-500 px-0.5">
                    Pertanyaan cepat:
                  </p>
                  {STARTER_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => sendMessage(q)}
                      className="w-full text-left rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-50 hover:border-indigo-200 transition cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={cn(
                    "flex flex-col gap-1.5",
                    m.role === "user" ? "items-end" : "items-start"
                  )}
                >
                  <div
                    className={cn(
                      "max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap",
                      m.role === "user"
                        ? "bg-indigo-600 text-white rounded-br-sm"
                        : "bg-white text-slate-800 border border-slate-200/80 rounded-bl-sm shadow-2xs"
                    )}
                  >
                    {m.content}
                  </div>
                  {m.suggestedLinks && m.suggestedLinks.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 max-w-[92%]">
                      {m.suggestedLinks.map((link) => (
                        <Link
                          key={link.href}
                          href={link.href}
                          onClick={() => setOpen(false)}
                          className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100 transition"
                        >
                          {link.label}
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
            {loading && (
              <div className="flex items-center gap-2 rounded-2xl bg-white border border-slate-200/80 px-3.5 py-2.5 text-xs text-slate-500 w-fit">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                Sedang mencari jawaban…
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Input */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t border-slate-200 bg-white p-2.5 shrink-0"
          >
            <Input
              placeholder="Tulis pertanyaan Anda…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={loading}
              className="h-9 text-xs"
            />
            <Button
              type="submit"
              size="icon-sm"
              disabled={loading || !input.trim()}
              aria-label="Kirim pertanyaan"
            >
              <Send className="h-3.5 w-3.5" />
            </Button>
          </form>
        </div>
      )}

      {/* Floating Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? "Tutup chatbot bantuan" : "Buka chatbot bantuan TEMAN"}
        className="pointer-events-auto inline-flex h-12 w-12 sm:w-auto sm:px-4 items-center justify-center gap-2 rounded-full bg-indigo-600 text-white shadow-lg shadow-indigo-600/30 hover:bg-indigo-700 active:scale-95 transition cursor-pointer"
      >
        {open ? (
          <>
            <X className="h-5 w-5" />
            <span className="hidden sm:inline text-sm font-medium">Tutup</span>
          </>
        ) : (
          <>
            <MessageSquareText className="h-5 w-5" />
            <span className="hidden sm:inline text-sm font-medium">Bantuan</span>
          </>
        )}
      </button>
    </div>
  );
}
