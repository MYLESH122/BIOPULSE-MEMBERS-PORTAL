-- Safe, idempotent migration for join_requests & chat_messages Realtime
create table if not exists public.join_requests (
  id uuid default gen_random_uuid() primary key,
  full_name text not null,
  email text not null,
  role text default 'Member',
  status text default 'pending',
  created_at timestamptz default now()
);

create table if not exists public.chat_messages (
  id uuid default gen_random_uuid() primary key,
  sender_name text not null,
  message text not null,
  created_at timestamptz default now()
);

alter table public.join_requests enable row level security;
alter table public.chat_messages enable row level security;

drop policy if exists "public_join_requests_all" on public.join_requests;
create policy "public_join_requests_all" on public.join_requests
  for all using (true) with check (true);

drop policy if exists "public_chat_messages_all" on public.chat_messages;
create policy "public_chat_messages_all" on public.chat_messages
  for all using (true) with check (true);

do $$
begin
  alter publication supabase_realtime add table public.join_requests;
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.chat_messages;
exception
  when duplicate_object then null;
end $$;
