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
  if (/already registered|already been registered|user_already_exists/i.test(m)) return 'An account with this email already exists. Sign in instead, or tap Continue with Google if you signed up that way.';
  if (/invalid login credentials/i.test(m)) return 'Wrong email or password. If you signed up with Google, tap Continue with Google instead.';
  if (/email not confirmed/i.test(m)) return 'Please confirm your email first. Check your inbox for the link we sent.';
  if (/rate limit|too many/i.test(m)) return 'Too many attempts. Please wait a few minutes and try again.';
  if (/error sending confirmation|sending.*email|smtp/i.test(m)) return 'We could not send the confirmation email right now. Please try again shortly or use Continue with Google.';
  if (/database error saving new user/i.test(m)) return 'We could not finish creating your account. Please try again in a moment.';
  if (/password/i.test(m) && /(short|least|weak)/i.test(m)) return 'Use a stronger password of at least 6 characters.';
  if (/provider is not enabled|unsupported provider/i.test(m)) return 'Google sign-in is not switched on yet. Please use email for now.';
  return m || 'Something went wrong. Please try again.';
}

const withTimeout = <T,>(p: PromiseLike<T>, ms = 15000): Promise<T> =>
  Promise.race([
    Promise.resolve(p),
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error('The server took too long to respond. Check your connection and try again.')), ms)),
  ]);

function ProfileErrorScreen({ message, onRetry, onSignOut }: { message: string; onRetry: () => void; onSignOut: () => void }) {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, background: '#0b0b0d', color: '#f4f4f5', fontFamily: "'Space Grotesk', system-ui, sans-serif" }}>
      <div style={{ width: '100%', maxWidth: 420, background: '#141417', border: '1px solid #26262b', borderRadius: 20, padding: 26, textAlign: 'center' }}>
        <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>We could not finish setting up your account</div>
        <div style={{ fontSize: 13, lineHeight: '20px', color: '#a1a1aa', marginBottom: 14 }}>You are signed in, but your profile could not be loaded.</div>
        <div style={{ fontSize: 12, padding: '10px 12px', borderRadius: 12, background: 'rgba(239,68,68,.12)', color: '#f87171', border: '1px solid rgba(239,68,68,.25)', marginBottom: 16, wordBreak: 'break-word' }}>{message}</div>
        <button onClick={onRetry} style={{ width: '100%', padding: 13, borderRadius: 12, border: 0, background: '#f5a524', color: '#1a1203', fontWeight: 700, marginBottom: 10 }}>Try again</button>
        <button onClick={onSignOut} style={{ width: '100%', padding: 13, borderRadius: 12, border: '1px solid #26262b', background: 'transparent', color: '#f4f4f5', fontWeight: 600 }}>Sign out</button>
      </div>
    </div>
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState('');
  const inflight = useRef<Map<string, Promise<void>>>(new Map());

  const persist = (u: User | null) => {
    setUser(u);
    try { u ? localStorage.setItem(STORE, JSON.stringify(u)) : localStorage.removeItem(STORE); } catch { /* ignore */ }
  };

  // Load the profile for a signed-in auth user. If it is missing, the database creates it (ensure_profile).
  // Throws with a readable message when it cannot, so the app can show it instead of bouncing to sign-up.
  const loadProfile = (authUser: any): Promise<void> => {
    if (!authUser?.id) return Promise.resolve();
    const existing = inflight.current.get(authUser.id);
    if (existing) return existing;
    const job = (async () => {
      let { data } = await withTimeout(supabase.from('users').select('*').eq('id', authUser.id).maybeSingle());
      if (!data) {
        const r = await withTimeout(supabase.rpc('ensure_profile'));
        if (r.error) {
          const missingFn = /ensure_profile/.test(r.error.message) && /(function|schema cache|could not find)/i.test(r.error.message);
          throw new Error(missingFn ? 'Run the latest signup migration (20251014000003) in Supabase first.' : r.error.message);
        }
        data = (r.data as any) || null;
      }
      if (!data || !(data as any).id) throw new Error('Your profile could not be created.');
      persist(data as User);
      setProfileError('');
    })().finally(() => { inflight.current.delete(authUser.id); });
    inflight.current.set(authUser.id, job);
    return job;
  };

  const reportProfileError = (e: any) => setProfileError(String(e?.message || e || 'Could not load your profile.'));

  useEffect(() => {
    let alive = true;

    (async () => {
      let sessionUser: any = null;
      try {
        const { data, error } = await withTimeout(supabase.auth.getSession());
        if (error) throw error;
        sessionUser = data.session?.user || null;
      } catch {
        // Invalid or expired refresh token: clear it so the app does not hang or loop
        try { await supabase.auth.signOut({ scope: 'local' }); } catch { /* ignore */ }
        try { localStorage.removeItem(STORE); } catch { /* ignore */ }
        setUser(null);
      }
      try {
        if (sessionUser) await loadProfile(sessionUser);
        else {
          // no real session: never restore a saved login, the person must sign in again
          try { localStorage.removeItem(STORE); } catch { /* ignore */ }
        }
      } catch (e) {
        if (alive) reportProfileError(e);
      } finally {
        if (alive) setLoading(false);
      }
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      // Never await Supabase calls inside this callback
      setTimeout(() => {
        if (event === 'SIGNED_OUT') { persist(null); setProfileError(''); return; }
        if (session?.user && (event === 'SIGNED_IN' || event === 'USER_UPDATED' || event === 'TOKEN_REFRESHED')) {
          loadProfile(session.user).catch(reportProfileError);
        }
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

  const retryProfile = async () => {
    setProfileError('');
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) await loadProfile(data.session.user);
    } catch (e) { reportProfileError(e); }
  };

  const demoLogin = async (email: string) => {
    const { data, error } = await supabase.from('users').select('*').eq('email', email).maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('User not found');
    persist(data as User);
  };

  // The sign-in form has its own "Please wait" state, so these do not flip the global loading flag
  // (flipping it unmounted the sign-in page and hid errors).
  const signIn = async (email: string, password: string) => {
    const { data, error } = await withTimeout(supabase.auth.signInWithPassword({ email: email.trim(), password }));
    if (error) throw new Error(friendlyAuthError(error));
    if (data.user) await loadProfile(data.user);
  };

  const signUp = async (email: string, password: string, displayName: string, accountType: AccountType = 'buyer'): Promise<SignUpResult> => {
    const { data, error } = await withTimeout(supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { display_name: displayName.trim(), account_type: accountType } },
    }));
    if (error) throw new Error(friendlyAuthError(error));
    // Supabase hides duplicates by returning a user with no identities
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new Error(friendlyAuthError('user_already_exists'));
    }
    if (data.session && data.user) {
      await loadProfile(data.user);
      return { needsConfirmation: false };
    }
    return { needsConfirmation: true };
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
    setProfileError('');
    persist(null);
  };

  const needsOnboarding = !!user && (user as any).onboarded === false;

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signUp, signInWithGoogle, signOut, demoLogin, refreshUser }}>
      {profileError && !user
        ? <ProfileErrorScreen message={profileError} onRetry={retryProfile} onSignOut={signOut} />
        : needsOnboarding ? <RoleChoiceScreen name={user?.display_name} onPick={completeOnboarding} /> : children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
