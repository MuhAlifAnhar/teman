"use client";

import {
  deleteToken,
  getMessaging,
  getToken,
  isSupported,
} from "firebase/messaging";
import { getFirebaseClientApp, isFirebaseClientConfigured } from "./client";

const DEVICE_ID_STORAGE_KEY = "teman_device_id";

export function isWebPushEnvConfigured(): boolean {
  return (
    isFirebaseClientConfigured() &&
    Boolean(process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY?.trim())
  );
}

export function getOrCreateClientDeviceId(): string {
  if (typeof window === "undefined") return "server";
  const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
  if (existing && existing.length >= 8) return existing;
  const fresh =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, fresh);
  return fresh;
}

export function detectDeviceMetadata() {
  if (typeof navigator === "undefined") {
    return {
      platform: "Web",
      browser: "Browser",
      deviceName: "Perangkat Web",
    };
  }
  const ua = navigator.userAgent;
  let platform = "Desktop";
  if (/android/i.test(ua)) platform = "Android";
  else if (/iPad/i.test(ua)) platform = "iPadOS";
  else if (/iPhone|iPod/i.test(ua)) platform = "iOS";
  else if (/Windows/i.test(ua)) platform = "Windows";
  else if (/Macintosh|Mac OS X/i.test(ua)) platform = "macOS";
  else if (/Linux/i.test(ua)) platform = "Linux";

  let browser = "Browser";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/OPR\//i.test(ua)) browser = "Opera";
  else if (/Chrome\//i.test(ua)) browser = "Chrome";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua)) browser = "Safari";

  return {
    platform,
    browser,
    deviceName: `${browser} di ${platform}`,
  };
}

export async function isPushSupportedOnBrowser(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (!("serviceWorker" in navigator) || !("Notification" in window)) {
    return false;
  }
  try {
    return await isSupported();
  } catch {
    return false;
  }
}

export async function getActiveServiceWorkerRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (existing) {
    await navigator.serviceWorker.ready;
    return existing;
  }
  const registered = await navigator.serviceWorker.register("/sw.js", {
    scope: "/",
  });
  await navigator.serviceWorker.ready;
  return registered;
}

export async function requestPermissionAndGetFcmToken(): Promise<{
  permission: NotificationPermission;
  token: string | null;
}> {
  const supported = await isPushSupportedOnBrowser();
  if (!supported) {
    throw new Error("Browser ini belum mendukung Web Push Notification (FCM).");
  }
  const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY?.trim();
  if (!vapidKey) {
    throw new Error(
      "NEXT_PUBLIC_FIREBASE_VAPID_KEY belum dikonfigurasi di environment variable."
    );
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return { permission, token: null };
  }

  const swReg = await getActiveServiceWorkerRegistration();
  const messaging = getMessaging(getFirebaseClientApp());
  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: swReg,
  });

  if (!token) {
    throw new Error("Gagal mendapatkan FCM registration token dari browser.");
  }

  return { permission, token };
}

export async function revokeCurrentFcmToken(): Promise<void> {
  const supported = await isPushSupportedOnBrowser();
  if (!supported) return;
  try {
    const messaging = getMessaging(getFirebaseClientApp());
    await deleteToken(messaging);
  } catch {
    // Non-fatal
  }
}
