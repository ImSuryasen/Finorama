begin;

create table public.finorama_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null,
  merchant text not null check (length(trim(merchant)) between 1 and 500),
  category text not null default 'Needs review',
  amount_cents bigint not null check (amount_cents between 1 and 9007199254740991),
  type text not null check (type in ('expense', 'income')),
  account text not null default '',
  tags text[] not null default '{}',
  created_at timestamptz not null default now()
);
create unique index finorama_transaction_identity on public.finorama_transactions
  (user_id, date, lower(trim(merchant)), amount_cents, lower(trim(account)));
create index finorama_transaction_history on public.finorama_transactions (user_id, date desc, id);

create table public.finorama_preferences (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null,
  value jsonb not null,
  primary key (user_id, key)
);

alter table public.finorama_transactions enable row level security;
alter table public.finorama_preferences enable row level security;
revoke all on public.finorama_transactions, public.finorama_preferences from public, anon, authenticated;
grant select, insert, delete on public.finorama_transactions to authenticated;
grant select, insert, update, delete on public.finorama_preferences to authenticated;
create policy "Own transactions" on public.finorama_transactions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Own preferences" on public.finorama_preferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit)
  values ('finorama-documents', 'finorama-documents', false, 20971520);
create policy "Read own Finorama documents" on storage.objects for select to authenticated
  using (bucket_id = 'finorama-documents' and (storage.foldername(name))[1] = (select auth.uid()::text));
create policy "Upload own Finorama documents" on storage.objects for insert to authenticated
  with check (bucket_id = 'finorama-documents' and storage.foldername(name) = array[(select auth.uid()::text)]);
create policy "Delete own Finorama documents" on storage.objects for delete to authenticated
  using (bucket_id = 'finorama-documents' and (storage.foldername(name))[1] = (select auth.uid()::text));
commit;
