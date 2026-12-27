"use client";

import { getFirebaseClientAuth, isFirebaseClientConfigured } from "../firebase/client";

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, status: number, code = "API_ERROR", details?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { requireAuth?: boolean } = {}
): Promise<T> {
  const { requireAuth = true, headers: extraHeaders, ...rest } = options;
  const headers = new Headers(extraHeaders);

  if (!headers.has("Content-Type") && rest.body && typeof rest.body === "string") {
    headers.set("Content-Type", "application/json");
  }

  if (requireAuth) {
    if (!isFirebaseClientConfigured()) {
      throw new ApiClientError(
        "Konfigurasi Firebase Client belum diisi di environment variable.",
        503,
        "CONFIG_MISSING"
      );
    }
    const user = getFirebaseClientAuth().currentUser;
    if (!user) {
      throw new ApiClientError("Silakan login terlebih dahulu.", 401, "UNAUTHORIZED");
    }
    const token = await user.getIdToken();
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(path, {
    ...rest,
    headers,
  });

  const contentType = res.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await res.json().catch(() => null) : await res.text().catch(() => "");

  if (!res.ok) {
    const errMsg =
      (payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
        ? payload.error
        : `Permintaan gagal (${res.status}).`) || "Permintaan gagal.";
    const errCode =
      payload && typeof payload === "object" && "code" in payload && typeof payload.code === "string"
        ? payload.code
        : "API_ERROR";
    const errDetails =
      payload && typeof payload === "object" && "details" in payload ? payload.details : undefined;
    throw new ApiClientError(errMsg, res.status, errCode, errDetails);
  }

  return payload as T;
}
