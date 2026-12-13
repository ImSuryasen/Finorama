import { useEffect, useMemo, useState } from 'react';
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { cloudWorkspace } from './cloud-data';
import { App } from './ui';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client = url && key?.startsWith('sb_publishable_')
  ? createClient(url, key, { auth: { flowType: 'pkce', storage: sessionStorage } }) : null;

function Accounts({ authClient }: { authClient: SupabaseClient }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() => {
    const query = new URLSearchParams(location.search);
    const fragment = new URLSearchParams(location.hash.slice(1));
    return query.get('error_description') ?? fragment.get('error_description') ?? '';
  });
  useEffect(() => {
    const { data } = authClient.auth.onAuthStateChange((_event, current) => {
      setSession(current); setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, [authClient]);
  const id = session?.user.id;
  const workspace = useMemo(() => id ? cloudWorkspace(authClient, id) : null, [authClient, id]);
  async function signIn() {
    setBusy(true); setError('');
    try {
      const result = await authClient.auth.signInWithOAuth({
        provider: 'github', options: { redirectTo: location.origin + location.pathname },
      });
      if (result.error) throw result.error;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not contact the sign-in service.');
      setBusy(false);
    }
  }
  if (loading) return <main className="login">Loading Finorama…</main>;
  if (workspace) return <App key={id} workspace={workspace} />;
  return <main className="login"><div className="login-card">
    <div className="brand-mark">F</div><h1>Finorama</h1>
    <p>Keep your transactions, net worth and documents in one private workspace. Sign in with the same GitHub account to return to it.</p>
    <button className="primary" disabled={busy} onClick={signIn}>{busy ? 'Opening GitHub…' : 'Sign in with GitHub'}</button>
    <small>Your first sign-in creates a workspace. Finorama does not request access to your repositories.</small>
    {error && <p className="error" role="alert">{error}</p>}
  </div></main>;
}

export default function CloudApp() {
  if (client) return <Accounts authClient={client} />;
  return <main className="login"><div className="login-card"><div className="brand-mark">F</div>
    <h1>Finorama</h1><p>The cloud workspace is not connected yet. Sign-in and saving are unavailable.</p>
    <a href="https://github.com/ImSuryasen/Finorama#deploy-to-github-pages">Deployment guide</a>
  </div></main>;
}
