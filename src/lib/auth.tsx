import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { AuthContext } from '@/lib/auth-context';
import type { Profile } from '@/lib/types';

type ProfileResult = {
  userId: string;
  profile: Omit<Profile, 'email'> | null;
  error: string | null;
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>();
  const [result, setResult] = useState<ProfileResult | null>(null);
  const activeUser = useRef<Session['user'] | null>(null);
  const request = useRef(0);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (activeUser.current?.id !== nextSession?.user.id) {
        request.current++;
        setResult(null);
      }
      activeUser.current = nextSession?.user ?? null;
      setSession(nextSession);
    });

    return () => {
      activeUser.current = null;
      subscription.unsubscribe();
    };
  }, []);

  const refreshProfile = useCallback(async () => {
    const user = activeUser.current;
    if (!user) return null;
    const requestId = ++request.current;
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, role, created_at')
      .eq('id', user.id)
      .maybeSingle();

    if (activeUser.current?.id !== user.id) return null;
    const profile = data as ProfileResult['profile'];
    if (requestId === request.current) {
      setResult({ userId: user.id, profile, error: error ? 'Could not load your profile.' : null });
    }
    if (error) throw new Error('Could not load your profile.');
    return profile ? { ...profile, email: activeUser.current.email ?? null } : null;
  }, []);

  const user = session?.user ?? null;
  const userId = user?.id;
  useEffect(() => {
    if (userId) void refreshProfile().catch(() => {});
  }, [userId, refreshProfile]);

  const currentResult = result?.userId === userId ? result : null;
  const profile = currentResult?.profile ? { ...currentResult.profile, email: user?.email ?? null } : null;

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }

  return (
    <AuthContext.Provider value={{
      session: session ?? null,
      user,
      profile,
      loading: session === undefined || Boolean(user && !currentResult),
      profileError: currentResult?.error ?? null,
      refreshProfile,
      signOut,
    }}>
      {children}
    </AuthContext.Provider>
  );
}
