"use client";

import * as React from "react";
import {
  onAuthStateChanged,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import {
  getFirebaseClientAuth,
  getMissingFirebaseClientKeys,
  isFirebaseClientConfigured,
} from "@/lib/firebase/client";
import { apiFetch } from "@/lib/api/client";
import type { MonthlyUsage, PlanQuota, UserPreferences, UserProfile } from "@/lib/types";

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  preferences: UserPreferences | null;
  usage: MonthlyUsage | null;
  quotas: PlanQuota | null;
  loading: boolean;
  configured: boolean;
  missingKeys: string[];
  error: string | null;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = React.useState<User | null>(null);
  const [profile, setProfile] = React.useState<UserProfile | null>(null);
  const [preferences, setPreferences] = React.useState<UserPreferences | null>(null);
  const [usage, setUsage] = React.useState<MonthlyUsage | null>(null);
  const [quotas, setQuotas] = React.useState<PlanQuota | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const configured = isFirebaseClientConfigured();
  const missingKeys = React.useMemo(() => getMissingFirebaseClientKeys(), []);

  const fetchBackendProfile = React.useCallback(async () => {
    try {
      setError(null);
      const data = await apiFetch<{
        profile: UserProfile;
        preferences: UserPreferences;
        usage: MonthlyUsage;
        quotas: PlanQuota;
      }>("/api/v1/users/me");
      setProfile(data.profile);
      setPreferences(data.preferences);
      setUsage(data.usage);
      setQuotas(data.quotas);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal memuat profil pengguna.";
      setError(msg);
    }
  }, []);

  React.useEffect(() => {
    if (!configured) {
      setLoading(false);
      return;
    }

    const auth = getFirebaseClientAuth();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await fetchBackendProfile();
      } else {
        setProfile(null);
        setPreferences(null);
        setUsage(null);
        setQuotas(null);
        setError(null);
      }
      setLoading(false);
    });

    return () => unsub();
  }, [configured, fetchBackendProfile]);

  const signOut = React.useCallback(async () => {
    if (!configured) return;
    await firebaseSignOut(getFirebaseClientAuth());
    setProfile(null);
    setPreferences(null);
    setUsage(null);
    setQuotas(null);
  }, [configured]);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        preferences,
        usage,
        quotas,
        loading,
        configured,
        missingKeys,
        error,
        refreshProfile: fetchBackendProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth harus digunakan di dalam AuthProvider.");
  }
  return ctx;
}
