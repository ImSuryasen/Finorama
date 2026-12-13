import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { cloudWorkspace } from './cloud-data';
import { App } from './ui';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client = url && key?.startsWith('sb_publishable_') ? createClient(url, key) : null;

function Accounts({ authClient }: { authClient: SupabaseClient }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [signup, setSignup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    const { data } = authClient.auth.onAuthStateChange((_event, current) => {
      setSession(current); setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, [authClient]);
  const id = session?.user.id;
  const workspace = useMemo(() => id ? cloudWorkspace(authClient, id) : null, [authClient, id]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const credentials = { email: String(form.get('email')).trim(), password: String(form.get('password')) };
    setBusy(true); setError(''); setMessage('');
    try {
      const result = signup
        ? await authClient.auth.signUp({ ...credentials, options: { emailRedirectTo: location.origin + location.pathname } })
        : await authClient.auth.signInWithPassword(credentials);
      if (result.error) throw result.error;
      if (signup && !result.data.session) {
        setMessage('Check your email to confirm your account, then sign in.');
        setSignup(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not contact the sign-in service.');
    } finally { setBusy(false); }
  }
  if (loading) return <main className="login">Loading Finorama…</main>;
  if (workspace) return <App key={id} workspace={workspace} />;
  return <main className="login"><div className="login-card">
    <div className="brand-mark">F</div><h1>Finorama</h1>
    <p>{signup ? 'Create your private financial workspace.' : 'Sign in to your private financial workspace.'}</p>
    <form onSubmit={submit}>
      <label>Email<input name="email" type="email" autoComplete="email" required /></label>
      <label>Password<input name="password" type="password" minLength={signup ? 8 : undefined}
        autoComplete={signup ? 'new-password' : 'current-password'} required /></label>
      <button className="primary" disabled={busy}>{signup ? 'Create account' : 'Sign in'}</button>
    </form>
    <button disabled={busy} onClick={() => { setSignup(!signup); setError(''); setMessage(''); }}>
      {signup ? 'Already registered? Sign in' : 'New here? Create an account'}
    </button>
    {error && <p className="error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
  </div></main>;
}

export default function CloudApp() {
  if (client) return <Accounts authClient={client} />;
  return <main className="login"><div className="login-card"><div className="brand-mark">F</div>
    <h1>Finorama</h1><p>The cloud workspace is not connected yet. Sign-in and saving are unavailable.</p>
    <a href="https://github.com/ImSuryasen/Finorama#deploy-to-github-pages">Deployment guide</a>
  </div></main>;
}
