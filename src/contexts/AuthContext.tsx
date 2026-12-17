import { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { supabase, type User } from '../lib/supabase';
import RoleChoiceScreen, { type AccountType } from '../components/RoleChoice';

type SignUpResult = { needsConfirmation: boolean };

type AuthContextType = {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string, accountType?: AccountType) => Promise<SignUpResult>;
  signInWithGoogle: (accountType?: AccountType) => Promise<void>;
  signOut: () => Promise<void>;
  demoLogin: (email: string) => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);
const STORE = 'vms-demo-user';
const PENDING_ROLE = 'vms-pending-role';

export function friendlyAuthError(err: any): string {
  const m = String(err?.message || err || '');
  if (/already registered|already been registered|user_already_exists/i.test(m)) return 'An account with this email already exists. Sign in instead.';
  if (/invalid login credentials/i.test(m)) return 'Wrong email or password.';
  if (/email not confirmed/i.test(m)) return 'Please confirm your email first. Check your inbox for the link we sent.';
  if (/rate limit|too many/i.test(m)) return 'Too many attempts. Please wait a few minutes and try again.';
  if (/error sending confirmation|sending.*email|smtp/i.test(m)) return 'We could not send the confirmation email right now. Please try again shortly or use Continue with Google.';
  if (/database error saving new user/i.test(m)) return 'We could not finish creating your account. Please try again in a moment.';
  if (/password/i.test(m) && /(short|least|weak)/i.test(m)) return 'Use a stronger password of at least 6 characters.';
  if (/provider is not enabled|unsupported provider/i.test(m)) return 'Google sign-in is not switched on yet. Please use email for now.';
  return m || 'Something went wrong. Please try again.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const loadingFor = useRef<string | null>(null);

  const persist = (u: User | null) => {
    setUser(u);
    try { u ? localStorage.setItem(STORE, JSON.stringify(u)) : localStorage.removeItem(STORE); } catch { /* ignore */ }
  };

  // Load (or create) the profile row for a real signed-in auth user
  const loadProfile = async (authUser: any) => {
    if (!authUser?.id || loadingFor.current === authUser.id) return;
    loadingFor.current = authUser.id;
    try {
      let { data } = await supabase.from('users').select('*').eq('id', authUser.id).maybeSingle();
      if (!data) {
        const meta = authUser.user_metadata || {};
        const name = meta.display_name || meta.full_name || meta.name || (authUser.email || 'VMS user').split('@')[0];
        const ins = await supabase.from('users')
          .upsert({ id: authUser.id, email: authUser.email, display_name: name, avatar_url: meta.avatar_url || meta.picture || null }, { onConflict: 'id' })
          .select().maybeSingle();
        data = ins.data || (await supabase.from('users').select('*').eq('id', authUser.id).maybeSingle()).data;
      }
      if (data) persist(data as User);
    } finally {
      loadingFor.current = null;
    }
  };

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (data.session?.user) await loadProfile(data.session.user);
        else {
          const saved = localStorage.getItem(STORE);
          if (saved) setUser(JSON.parse(saved)); // legacy demo login
        }
      } catch {
        // Invalid or expired refresh token: clear it so the app does not hang or loop
        try { await supabase.auth.signOut({ scope: 'local' }); } catch { /* ignore */ }
        try { localStorage.removeItem(STORE); } catch { /* ignore */ }
        setUser(null);
      } finally {
        if (alive) setLoading(false);
      }
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      // Never await Supabase calls inside this callback
      setTimeout(() => {
        if (event === 'SIGNED_OUT') { persist(null); return; }
        if (session?.user && (event === 'SIGNED_IN' || event === 'USER_UPDATED' || event === 'TOKEN_REFRESHED')) loadProfile(session.user);
      }, 0);
    });

    return () => { alive = false; sub.subscription.unsubscribe(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // If a role was picked before the Google redirect, apply it automatically
  useEffect(() => {
    if (!user || (user as any).onboarded !== false) return;
    let pending: string | null = null;
    try { pending = localStorage.getItem(PENDING_ROLE); } catch { /* ignore */ }
    if (pending === 'buyer' || pending === 'seller' || pending === 'rider') {
      completeOnboarding(pending as AccountType).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const completeOnboarding = async (type: AccountType) => {
    const { error } = await supabase.rpc('complete_onboarding', { p_account_type: type });
    if (error) throw new Error(/complete_onboarding/.test(error.message) ? 'Run the signup migration in Supabase first.' : error.message);
    try { localStorage.removeItem(PENDING_ROLE); } catch { /* ignore */ }
    await refreshUser();
  };

  const refreshUser = async () => {
    const { data: s } = await supabase.auth.getSession();
    const id = s.session?.user?.id || user?.id;
    if (!id) return;
    const { data } = await supabase.from('users').select('*').eq('id', id).maybeSingle();
    if (data) persist(data as User);
  };

  const demoLogin = async (email: string) => {
    const { data, error } = await supabase.from('users').select('*').eq('email', email).maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('User not found');
    persist(data as User);
  };

  const signIn = async (email: string, password: string) => {
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw new Error(friendlyAuthError(error));
      if (data.user) await loadProfile(data.user);
    } finally {
      setLoading(false);
    }
  };

  const signUp = async (email: string, password: string, displayName: string, accountType: AccountType = 'buyer'): Promise<SignUpResult> => {
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { display_name: displayName.trim(), account_type: accountType } },
      });
      if (error) throw new Error(friendlyAuthError(error));
      // Supabase hides duplicates by returning a user with no identities
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        throw new Error('An account with this email already exists. Sign in instead.');
      }
      if (data.session && data.user) {
        await loadProfile(data.user);
        return { needsConfirmation: false };
      }
      return { needsConfirmation: true };
    } finally {
      setLoading(false);
    }
  };

  const signInWithGoogle = async (accountType?: AccountType) => {
    try { accountType ? localStorage.setItem(PENDING_ROLE, accountType) : localStorage.removeItem(PENDING_ROLE); } catch { /* ignore */ }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin, queryParams: { prompt: 'select_account' } },
    });
    if (error) throw new Error(friendlyAuthError(error));
  };

  const signOut = async () => {
    try { await supabase.auth.signOut(); } catch { /* ignore */ }
    persist(null);
  };

  const needsOnboarding = !!user && (user as any).onboarded === false;

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signUp, signInWithGoogle, signOut, demoLogin, refreshUser }}>
      {needsOnboarding ? <RoleChoiceScreen name={user?.display_name} onPick={completeOnboarding} /> : children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
