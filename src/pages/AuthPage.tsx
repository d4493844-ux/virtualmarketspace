import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, MailCheck } from 'lucide-react';
import '../styles/floor.css';
import { useAuth, friendlyAuthError } from '../contexts/AuthContext';
import { RoleOptions, type AccountType } from '../components/RoleChoice';

function GoogleG() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export default function AuthPage() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('buyer');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState('');

  const { signIn, signUp, signInWithGoogle } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isLogin && !displayName.trim()) { setError('Please enter your name.'); return; }
    setBusy(true);
    try {
      if (isLogin) {
        await signIn(email, password);
        navigate('/');
      } else {
        const r = await signUp(email, password, displayName, accountType);
        if (r.needsConfirmation) setSentTo(email.trim());
        else navigate('/');
      }
    } catch (err: any) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    setError('');
    setBusy(true);
    try {
      // On the Create Account tab the chosen account type is applied after Google returns
      await signInWithGoogle(isLogin ? undefined : accountType);
    } catch (err: any) {
      setError(friendlyAuthError(err));
      setBusy(false);
    }
  };

  const switchMode = (login: boolean) => { setIsLogin(login); setError(''); setSentTo(''); setPassword(''); };

  const label: React.CSSProperties = { display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '.12em', textTransform: 'uppercase', color: '#71717a', marginBottom: 6 };

  return (
    <div className="mf-root" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 16px' }}>
      <div style={{ width: '100%', maxWidth: 400 }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div className="mf-logo-mark" style={{ width: 60, height: 60, borderRadius: 18, fontSize: 17, margin: '0 auto 14px' }}>VMS</div>
          <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-.02em' }}>Virtual Market Space</div>
          <div className="mf-muted" style={{ fontSize: 13, marginTop: 4 }}>Sellers become brands</div>
        </div>

        <div className="mf-card" style={{ padding: 20, borderRadius: 20 }}>
          {sentTo ? (
            <div style={{ textAlign: 'center', padding: '10px 0' }}>
              <MailCheck size={44} color="#2dd4bf" style={{ display: "block", margin: "0 auto" }} />
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 12 }}>Check your email</div>
              <div className="mf-muted" style={{ fontSize: 14, marginTop: 8, lineHeight: 1.5 }}>
                We sent a confirmation link to <b style={{ color: '#f5f5f4' }}>{sentTo}</b>. Open it, then come back and sign in.
              </div>
              <button className="mf-btn amber" style={{ width: '100%', marginTop: 18 }} onClick={() => switchMode(true)}>Go to sign in</button>
            </div>
          ) : (
            <>
              <div className="mf-seg" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 18 }}>
                <button type="button" className={isLogin ? 'on' : ''} onClick={() => switchMode(true)}>Sign in</button>
                <button type="button" className={!isLogin ? 'on' : ''} onClick={() => switchMode(false)}>Create account</button>
              </div>

              {!isLogin && (
                <div style={{ marginBottom: 14 }}>
                  <span style={label}>I want to join as</span>
                  <RoleOptions value={accountType} onChange={setAccountType} />
                </div>
              )}

              <button type="button" onClick={google} disabled={busy}
                style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, padding: '12px 14px', borderRadius: 12, background: '#fff', color: '#1f1f1f', border: 0, fontWeight: 700, fontSize: 14, opacity: busy ? 0.6 : 1 }}>
                <GoogleG /> Continue with Google
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '16px 0', color: '#71717a', fontSize: 12 }}>
                <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,.08)' }} /> or use email <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,.08)' }} />
              </div>

              <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 14 }}>
                {!isLogin && (
                  <div>
                    <label style={label}>Full name</label>
                    <input className="mf-input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="e.g. Chidi Okeke" autoComplete="name" />
                  </div>
                )}
                <div>
                  <label style={label}>Email address</label>
                  <input className="mf-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required autoComplete="email" />
                </div>
                <div>
                  <label style={label}>Password</label>
                  <div style={{ position: 'relative' }}>
                    <input className="mf-input" style={{ paddingRight: 44 }} type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" required minLength={6} autoComplete={isLogin ? 'current-password' : 'new-password'} />
                    <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label="Show password"
                      style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 0, color: '#a1a1aa', display: 'flex' }}>
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                {error && <div style={{ fontSize: 13, padding: '10px 12px', borderRadius: 12, background: 'rgba(239,68,68,.12)', color: '#f87171', border: '1px solid rgba(239,68,68,.25)' }}>{error}</div>}

                <button type="submit" className="mf-btn amber" disabled={busy} style={{ width: '100%', padding: 14 }}>
                  {busy ? 'Please wait...' : isLogin ? 'Sign in' : accountType === 'rider' ? 'Apply and create account' : 'Create account'}
                </button>
              </form>
              {accountType === 'rider' && !isLogin && <div style={{ fontSize: 12, color: '#f5a524', marginTop: 10 }}>Rider applications are reviewed by our team. You will be notified once approved.</div>}
            </>
          )}
        </div>

        <p style={{ textAlign: 'center', fontSize: 12, color: '#71717a', marginTop: 18 }}>
          By continuing you agree to the VMS <a href="/terms" style={{ color: '#f5f5f4', fontWeight: 600 }}>Terms of Service</a> and <a href="/privacy" style={{ color: '#f5f5f4', fontWeight: 600 }}>Privacy Policy</a>
        </p>
      </div>
    </div>
  );
}
