import type { SupabaseClient } from '@supabase/supabase-js';

const defaults = {
  selectedPeriod: 'all-time', accounts: [], tags: [], netWorthConfigured: false,
  categories: ['Housing', 'Groceries', 'Shopping', 'Dining', 'Transportation', 'Utilities',
    'Subscriptions', 'Insurance', 'Health', 'Entertainment', 'Income', 'Needs review', 'Other'],
};

function checked<T>(result: { data: T; error: { message: string; code?: string } | null }): NonNullable<T> {
  if (result.error) {
    throw new Error(result.error.code === '23505' ? 'This transaction is already saved.' : result.error.message);
  }
  if (result.data === null || result.data === undefined) throw new Error('No data returned by the database.');
  return result.data;
}

async function pages<T>(read: (offset: number, limit: number) => Promise<T[]>): Promise<T[]> {
  const result: T[] = [];
  for (;;) {
    const batch = await read(result.length, 100);
    result.push(...batch);
    if (batch.length < 100) return result;
  }
}

export function cloudWorkspace(client: SupabaseClient, owner: string) {
  const bucket = client.storage.from('finorama-documents');
  const tx = () => client.from('finorama_transactions');
  const prefs = () => client.from('finorama_preferences');
  const documents = () => pages(async (offset, limit) => {
    const files = checked(await bucket.list(owner, { offset, limit, sortBy: { column: 'name', order: 'asc' } }));
    return files.map(f => {
      const encoded = f.name.slice(37).replace(/-/g, '+').replace(/_/g, '/');
      const filename = new TextDecoder().decode(Uint8Array.from(atob(encoded), c => c.charCodeAt(0)));
      return { id: f.name, filename, size: Number(f.metadata?.size ?? 0),
        status: 'review', created_at: f.created_at ?? '' };
    });
  });
  async function removeFiles(keys: string[]) {
    for (let i = 0; i < keys.length; i += 100) {
      checked(await bucket.remove(keys.slice(i, i + 100).map(key => `${owner}/${key}`)));
    }
  }
  return {
    async download(id: string, filename: string) {
      const blob = checked(await bucket.download(`${owner}/${id}`));
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = filename; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    },
    async request(path: string, init?: RequestInit) {
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      if (path === '/api/state' && method === 'GET') {
        const [rows, settingsRows, files] = await Promise.all([
          pages(async (offset, limit) => checked(await tx().select('*').eq('user_id', owner)
            .order('date', { ascending: false }).order('id').range(offset, offset + limit - 1))),
          prefs().select('key,value').eq('user_id', owner).then(checked),
          documents(),
        ]);
        const settings = { ...defaults, ...Object.fromEntries(settingsRows.map(s => [s.key, s.value])) };
        return { transactions: rows.map(t => ({ ...t, amount: Number(t.amount_cents) / 100 })),
          settings, tags: settings.tags, rules: [], documents: files.sort((a, b) => b.created_at.localeCompare(a.created_at)) };
      }
      if (path === '/api/preferences' && method === 'PUT') {
        const { error } = await prefs().upsert(Object.entries(body).map(([key, value]) => ({ user_id: owner, key, value })),
          { onConflict: 'user_id,key' });
        if (error) throw new Error(error.message);
      } else if (path === '/api/transactions' && method === 'POST') {
        const { date, merchant, amount_cents, type, category, account, tags } = body;
        checked(await tx().insert({ user_id: owner, date, merchant, amount_cents, type, category, account, tags }).select('id').single());
      } else if (path === '/api/transactions' && method === 'DELETE') {
        checked(await tx().delete().eq('user_id', owner).eq('id', body.id).select('id').single());
      } else if (path === '/api/documents' && method === 'POST' && init?.body instanceof FormData) {
        for (const file of init.body.getAll('files')) {
          if (!(file instanceof File)) throw new Error('Choose a file to upload.');
          if (file.size > 20 * 1024 * 1024) throw new Error(`${file.name} exceeds 20 MB.`);
          const bytes = new TextEncoder().encode(file.name);
          if (bytes.length > 255) throw new Error('Choose a filename shorter than 256 bytes.');
          const encoded = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
          const key = `${crypto.randomUUID()}-${encoded}`;
          checked(await bucket.upload(`${owner}/${key}`, file));
        }
      } else if (path === '/api/documents' && method === 'DELETE') {
        await removeFiles([body.id]);
      } else if (path === '/api/state' && method === 'DELETE' && body.confirmation === 'DELETE ALL LEDGERLY DATA') {
        await removeFiles((await documents()).map(f => f.id));
        for (const table of [tx(), prefs()]) {
          const { error } = await table.delete().eq('user_id', owner);
          if (error) throw new Error(error.message);
        }
      } else if (path === '/api/logout' && method === 'POST') {
        const { error } = await client.auth.signOut({ scope: 'local' });
        if (error) throw new Error(error.message);
      } else {
        throw new Error('This action is not available in the cloud workspace.');
      }
      return { ok: true };
    },
  };
}
