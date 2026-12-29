import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { StaffProfile, StaffRole } from '@/types/database';

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: StaffProfile | null;
  loading: boolean;
  error: string | null;
  configured: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signInPreviewRole: (role: StaffRole) => void;
  signOut: () => Promise<void>;
  hasRole: (roles: StaffRole[]) => boolean;
}

const PREVIEW_ROLE_KEY = 'rqr_preview_staff_role';

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<StaffProfile | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);

  const loadProfile = useCallback(async (userId: string) => {
    const { data, error: profileError } = await supabase
      .from('staff_profiles')
      .select('id, email, full_name, role, is_active, created_at, updated_at')
      .eq('id', userId)
      .maybeSingle();

    if (profileError) {
      setProfile(null);
      setError('Could not verify your staff role. Contact an admin.');
      return null;
    }

    if (!data || !data.is_active) {
      setProfile(null);
      setError(
        data && !data.is_active
          ? 'Your staff account is deactivated.'
          : 'This account does not have an assigned staff profile.',
      );
      return null;
    }

    setError(null);
    setProfile(data as StaffProfile);
    return data as StaffProfile;
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      try {
        const savedRole = localStorage.getItem(PREVIEW_ROLE_KEY) as StaffRole | null;
        if (savedRole && ['admin', 'counter', 'kitchen', 'waiter'].includes(savedRole)) {
          const now = new Date().toISOString();
          setProfile({
            id: `preview-${savedRole}`,
            email: `${savedRole}@preview.local`,
            full_name: `Preview ${savedRole.charAt(0).toUpperCase() + savedRole.slice(1)}`,
            role: savedRole,
            is_active: true,
            created_at: now,
            updated_at: now,
          });
        }
      } catch {
        // ignore storage errors
      }
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      if (data.session?.user) {
        await loadProfile(data.session.user.id);
      }
      if (mounted) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession?.user) {
        void loadProfile(nextSession.user.id);
      } else {
        setProfile(null);
        setError(null);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (!isSupabaseConfigured) {
        return {
          error:
            'Supabase is not configured yet. Copy .env.example to .env and add your project URL & anon key.',
        };
      }

      setError(null);
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError || !data.user) {
        return { error: signInError?.message || 'Invalid email or password.' };
      }

      const staffProfile = await loadProfile(data.user.id);
      if (!staffProfile) {
        await supabase.auth.signOut();
        return {
          error:
            'Signed in, but no active staff profile exists for this account. Ask an admin to add your role in staff_profiles.',
        };
      }

      return { error: null };
    },
    [loadProfile],
  );

  const signInPreviewRole = useCallback((role: StaffRole) => {
    // Strictly disabled whenever real Supabase credentials are configured
    if (isSupabaseConfigured) return;
    const now = new Date().toISOString();
    try {
      localStorage.setItem(PREVIEW_ROLE_KEY, role);
    } catch {
      // ignore
    }
    setProfile({
      id: `preview-${role}`,
      email: `${role}@preview.local`,
      full_name: `Preview ${role.charAt(0).toUpperCase() + role.slice(1)}`,
      role,
      is_active: true,
      created_at: now,
      updated_at: now,
    });
    setError(null);
  }, []);

  const signOut = useCallback(async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    } else {
      try {
        localStorage.removeItem(PREVIEW_ROLE_KEY);
      } catch {
        // ignore
      }
    }
    setSession(null);
    setProfile(null);
    setError(null);
  }, []);

  const hasRole = useCallback(
    (roles: StaffRole[]) => {
      if (!profile || !profile.is_active) return false;
      return roles.includes(profile.role);
    },
    [profile],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      session,
      profile,
      loading,
      error,
      configured: isSupabaseConfigured,
      signIn,
      signInPreviewRole,
      signOut,
      hasRole,
    }),
    [session, profile, loading, error, signIn, signInPreviewRole, signOut, hasRole],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}
