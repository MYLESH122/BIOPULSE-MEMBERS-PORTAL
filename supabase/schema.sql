-- BioPulse Complete Supabase PostgreSQL Schema, RLS Policies, Triggers, Storage & Realtime
-- Project: xcxjhifajewmgmhdefdo

create extension if not exists pgcrypto;

-- 1. Sequential Employee ID Sequence (BP-0001, BP-0002, ...)
create sequence if not exists public.biopulse_emp_seq start 1;

create or replace function public.next_biopulse_employee_id()
returns text
language plpgsql
security definer
as $$
declare
  seq_val bigint;
begin
  seq_val := nextval('public.biopulse_emp_seq');
  return 'BP-' || lpad(seq_val::text, 4, '0');
end;
$$;

-- 2. Site State (Shared CMS / Portal Corrections)
create table if not exists public.site_state (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz default now()
);

-- 3. Profiles (Single Source of Truth for Leadership + Approved/Pending Members)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text not null,
  role text not null default 'member' check (role in ('chairman', 'vice_chairman', 'ceo', 'member')),
  designation text default 'Member',
  department text default 'Artificial Intelligence and Data Science',
  employee_id text unique,
  blood_group text default 'O+',
  joining_date text default to_char(current_date, 'DD/MM/YYYY'),
  phone text default '',
  emergency_phone text default '',
  photo_url text,
  portfolio_url text,
  bio text,
  college_name text,
  year_of_study text,
  qualification text,
  skills text,
  interests text,
  approval_status text not null default 'pending' check (approval_status in ('pending', 'approved', 'rejected')),
  is_active boolean default true,
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Auto-assign sequential BP-0001 ID when profile is approved and employee_id is blank
create or replace function public.assign_employee_id_on_approve()
returns trigger
language plpgsql
security definer
as $$
begin
  if new.approval_status = 'approved' and (new.employee_id is null or btrim(new.employee_id) = '') then
    new.employee_id := public.next_biopulse_employee_id();
  end if;
  if new.approval_status = 'approved' and new.approved_at is null then
    new.approved_at := now();
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_assign_employee_id on public.profiles;
create trigger trg_assign_employee_id
before insert or update on public.profiles
for each row execute function public.assign_employee_id_on_approve();

-- 4. Join Requests
create table if not exists public.join_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  full_name text not null,
  email text not null,
  phone text not null,
  emergency_phone text default '',
  blood_group text default 'O+',
  designation text,
  category text default 'Artificial Intelligence and Data Science',
  college_name text,
  year_of_study text,
  qualification text,
  skills text,
  interests text,
  introduction text default '',
  photo_url text,
  status text default 'pending' check (status in ('pending', 'approved', 'accepted', 'rejected')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz default now()
);

-- 5. Live Chat
create table if not exists public.live_chat (
  id uuid primary key default gen_random_uuid(),
  channel_id text default 'general' not null,
  sender_id uuid,
  sender_name text not null,
  sender_role text not null,
  message text not null,
  created_at timestamptz default now()
);

-- 6. Projects, Gallery, Posts, Documents, Notifications, Activity Logs, Contact, Customers
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text,
  tagline text,
  category text default 'AI',
  summary text default '',
  description text default '',
  highlights jsonb default '[]'::jsonb,
  status text default 'Active',
  image_url text,
  is_featured boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.gallery_photos (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  caption text,
  category text default 'Innovation',
  image_url text not null,
  created_at timestamptz default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  summary text,
  content text not null default '',
  cover_url text,
  published boolean default true,
  author_id uuid,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text default 'General',
  description text,
  file_url text not null,
  file_name text default '',
  is_public boolean default false,
  uploaded_by uuid,
  created_at timestamptz default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  type text default 'info',
  recipient_id uuid,
  is_read boolean default false,
  created_at timestamptz default now()
);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_name text not null,
  actor_role text not null,
  action text not null,
  target_type text not null,
  target_id text,
  details text,
  created_at timestamptz default now()
);

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  subject text default '',
  message text not null,
  created_at timestamptz default now()
);

create table if not exists public.company_settings (
  id text primary key,
  email text not null,
  phone text not null,
  office_label text not null,
  location text not null,
  updated_at timestamptz default now()
);

create table if not exists public.customers (
  uid uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null,
  organization text default '',
  phone text default '',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.customer_requests (
  id uuid primary key default gen_random_uuid(),
  customer_uid uuid not null references auth.users(id) on delete cascade,
  customer_email text not null,
  customer_name text not null,
  organization text default '',
  service_category text not null,
  project_title text not null,
  notes text not null,
  attachment_url text,
  attachment_name text,
  status text default 'submitted' check (status in ('submitted', 'in_review', 'in_progress', 'completed', 'closed')),
  admin_notes text,
  deliverable_url text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.customer_request_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.customer_requests(id) on delete cascade,
  sender_uid uuid not null references auth.users(id) on delete cascade,
  sender_name text not null,
  sender_role text not null check (sender_role in ('customer', 'admin')),
  text text not null,
  created_at timestamptz default now()
);

-- 7. Leadership & Approved Member Helper Functions
create or replace function public.is_leadership()
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role in ('chairman', 'vice_chairman', 'ceo')
      and approval_status = 'approved'
      and is_active = true
  );
$$;

create or replace function public.is_approved_member()
returns boolean
language sql
stable
security definer
as $$
  select public.is_leadership() or exists (
    select 1 from public.profiles
    where id = auth.uid()
      and approval_status = 'approved'
      and is_active = true
  );
$$;

-- 8. Grant Table Privileges (RLS enforces actual row-level access) & Enable Row Level Security
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;
alter default privileges in schema public grant usage, select on sequences to anon, authenticated;

alter table public.site_state enable row level security;
alter table public.profiles enable row level security;
alter table public.join_requests enable row level security;
alter table public.live_chat enable row level security;
alter table public.projects enable row level security;
alter table public.gallery_photos enable row level security;
alter table public.posts enable row level security;
alter table public.documents enable row level security;
alter table public.notifications enable row level security;
alter table public.activity_logs enable row level security;
alter table public.contact_messages enable row level security;
alter table public.company_settings enable row level security;
alter table public.customers enable row level security;
alter table public.customer_requests enable row level security;
alter table public.customer_request_messages enable row level security;

-- 9. RLS Policies
drop policy if exists "site_state_public_read" on public.site_state;
create policy "site_state_public_read" on public.site_state for select using (true);
drop policy if exists "site_state_leadership_write" on public.site_state;
create policy "site_state_leadership_write" on public.site_state for all using (public.is_leadership()) with check (public.is_leadership());

drop policy if exists "profiles_public_approved_read" on public.profiles;
create policy "profiles_public_approved_read" on public.profiles for select using (
  approval_status = 'approved' or auth.uid() = id or public.is_leadership()
);
drop policy if exists "profiles_insert_self_or_leadership" on public.profiles;
create policy "profiles_insert_self_or_leadership" on public.profiles for insert with check (
  public.is_leadership() or (auth.uid() = id and approval_status = 'pending' and role = 'member')
);
drop policy if exists "profiles_update_leadership" on public.profiles;
create policy "profiles_update_leadership" on public.profiles for update using (
  public.is_leadership()
) with check (public.is_leadership());
drop policy if exists "profiles_delete_leadership" on public.profiles;
create policy "profiles_delete_leadership" on public.profiles for delete using (public.is_leadership());

drop policy if exists "join_requests_insert_public" on public.join_requests;
create policy "join_requests_insert_public" on public.join_requests for insert with check (
  status = 'pending' and designation is null
);
drop policy if exists "join_requests_read_leadership_or_self" on public.join_requests;
create policy "join_requests_read_leadership_or_self" on public.join_requests for select using (
  public.is_leadership() or auth.uid() = user_id
);
drop policy if exists "join_requests_update_leadership" on public.join_requests;
create policy "join_requests_update_leadership" on public.join_requests for update using (public.is_leadership());
drop policy if exists "join_requests_delete_leadership" on public.join_requests;
create policy "join_requests_delete_leadership" on public.join_requests for delete using (public.is_leadership());

drop policy if exists "live_chat_read_auth" on public.live_chat;
create policy "live_chat_read_auth" on public.live_chat for select using (public.is_approved_member());
drop policy if exists "live_chat_insert_auth" on public.live_chat;
create policy "live_chat_insert_auth" on public.live_chat for insert with check (public.is_approved_member());
drop policy if exists "live_chat_delete_leadership" on public.live_chat;
create policy "live_chat_delete_leadership" on public.live_chat for delete using (public.is_leadership());

drop policy if exists "projects_read" on public.projects;
create policy "projects_read" on public.projects for select using (true);
drop policy if exists "projects_write" on public.projects;
create policy "projects_write" on public.projects for all using (public.is_approved_member()) with check (public.is_approved_member());

drop policy if exists "gallery_read" on public.gallery_photos;
create policy "gallery_read" on public.gallery_photos for select using (true);
drop policy if exists "gallery_write" on public.gallery_photos;
create policy "gallery_write" on public.gallery_photos for all using (public.is_approved_member()) with check (public.is_approved_member());

drop policy if exists "posts_read" on public.posts;
create policy "posts_read" on public.posts for select using (published = true or public.is_approved_member());
drop policy if exists "posts_write" on public.posts;
create policy "posts_write" on public.posts for all using (public.is_approved_member()) with check (public.is_approved_member());

drop policy if exists "documents_read" on public.documents;
create policy "documents_read" on public.documents for select using (is_public = true or public.is_approved_member());
drop policy if exists "documents_write" on public.documents;
create policy "documents_write" on public.documents for all using (public.is_leadership()) with check (public.is_leadership());

drop policy if exists "notifications_read" on public.notifications;
create policy "notifications_read" on public.notifications for select using (public.is_approved_member());
drop policy if exists "notifications_write" on public.notifications;
create policy "notifications_write" on public.notifications for all using (public.is_leadership()) with check (public.is_leadership());

drop policy if exists "activity_logs_leadership" on public.activity_logs;
create policy "activity_logs_leadership" on public.activity_logs for all using (public.is_leadership()) with check (public.is_leadership());

drop policy if exists "contact_insert_public" on public.contact_messages;
create policy "contact_insert_public" on public.contact_messages for insert with check (true);
drop policy if exists "contact_leadership_read" on public.contact_messages;
create policy "contact_leadership_read" on public.contact_messages for select using (public.is_leadership());
drop policy if exists "contact_leadership_delete" on public.contact_messages;
create policy "contact_leadership_delete" on public.contact_messages for delete using (public.is_leadership());

drop policy if exists "settings_read" on public.company_settings;
create policy "settings_read" on public.company_settings for select using (true);
drop policy if exists "settings_write" on public.company_settings;
create policy "settings_write" on public.company_settings for all using (public.is_leadership()) with check (public.is_leadership());

drop policy if exists "customers_own_or_leadership" on public.customers;
create policy "customers_own_or_leadership" on public.customers for all using (auth.uid() = uid or public.is_leadership()) with check (auth.uid() = uid or public.is_leadership());

drop policy if exists "customer_requests_create" on public.customer_requests;
create policy "customer_requests_create" on public.customer_requests for insert with check (auth.uid() = customer_uid and status = 'submitted');
drop policy if exists "customer_requests_read" on public.customer_requests;
create policy "customer_requests_read" on public.customer_requests for select using (auth.uid() = customer_uid or public.is_leadership());
drop policy if exists "customer_requests_update" on public.customer_requests;
create policy "customer_requests_update" on public.customer_requests for update using (public.is_leadership());
drop policy if exists "customer_requests_delete" on public.customer_requests;
create policy "customer_requests_delete" on public.customer_requests for delete using (public.is_leadership());

drop policy if exists "crm_read" on public.customer_request_messages;
create policy "crm_read" on public.customer_request_messages for select using (
  public.is_leadership() or exists (select 1 from public.customer_requests r where r.id = request_id and r.customer_uid = auth.uid())
);
drop policy if exists "crm_insert" on public.customer_request_messages;
create policy "crm_insert" on public.customer_request_messages for insert with check (
  auth.uid() = sender_uid and (
    public.is_leadership() or exists (select 1 from public.customer_requests r where r.id = request_id and r.customer_uid = auth.uid())
  )
);

-- 10. Storage Buckets & Policies
insert into storage.buckets (id, name, public)
values
  ('profile-photos', 'profile-photos', true),
  ('public-media', 'public-media', true),
  ('project-images', 'project-images', true),
  ('project-documents', 'project-documents', false),
  ('customer-uploads', 'customer-uploads', true)
on conflict (id) do nothing;

drop policy if exists "storage_public_read" on storage.objects;
create policy "storage_public_read" on storage.objects for select using (
  bucket_id in ('profile-photos', 'public-media', 'project-images', 'customer-uploads')
  or (bucket_id = 'project-documents' and auth.role() = 'authenticated')
);

drop policy if exists "storage_auth_upload" on storage.objects;
create policy "storage_auth_upload" on storage.objects for insert with check (
  bucket_id in ('profile-photos', 'public-media', 'project-images', 'project-documents', 'customer-uploads')
);

-- 11. Seed Initial Company Settings & Site State
insert into public.company_settings (id, email, phone, office_label, location)
values ('contact_info', 'biopulse23112026@gmail.com', '+91 8667051285', 'BioPulse Innovation Desk', 'Erode, Tamil Nadu')
on conflict (id) do nothing;

insert into public.site_state (id, data)
values ('main', '{"tagline":"Pulse of Innovation, Future of Technology","instagram":"@bio__pulse"}'::jsonb)
on conflict (id) do nothing;

-- 12. Admin RPCs for Creating Approved Members & Updating Member Passwords
create or replace function public.create_approved_member_rpc(
  p_full_name text,
  p_email text,
  p_password text default 'biopulse123',
  p_designation text default 'Member',
  p_department text default 'Artificial Intelligence and Data Science',
  p_bio text default null,
  p_photo_url text default null
)
returns public.profiles
language plpgsql
security definer
as $$
declare
  v_email text := lower(btrim(p_email));
  v_pass text := coalesce(nullif(btrim(p_password), ''), 'biopulse123');
  v_uid uuid;
  v_profile public.profiles%rowtype;
begin
  if not public.is_leadership() then
    raise exception 'Permission denied: only Chairman, Vice-Chairman, or CEO can create members.' using errcode = '42501';
  end if;

  if v_email = '' or btrim(p_full_name) = '' then
    raise exception 'Name and email are required.';
  end if;

  if length(v_pass) < 6 then
    raise exception 'Password must be at least 6 characters.';
  end if;

  select id into v_uid from auth.users where lower(email) = v_email limit 1;

  if v_uid is null then
    v_uid := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000',
      v_uid,
      'authenticated',
      'authenticated',
      v_email,
      extensions.crypt(v_pass, extensions.gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object(
        'full_name', btrim(p_full_name),
        'role', 'member',
        'designation', coalesce(nullif(btrim(p_designation), ''), 'Member'),
        'department', coalesce(nullif(btrim(p_department), ''), 'Artificial Intelligence and Data Science'),
        'photo_url', p_photo_url,
        'bio', p_bio
      ),
      now(), now(), '', '', '', ''
    );

    insert into auth.identities (
      id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(),
      v_uid,
      jsonb_build_object('sub', v_uid::text, 'email', v_email),
      'email',
      v_uid::text,
      now(), now(), now()
    );
  end if;

  insert into public.profiles (
    id, email, full_name, role, designation, department, bio, photo_url,
    approval_status, is_active, approved_by
  ) values (
    v_uid,
    v_email,
    btrim(p_full_name),
    'member',
    coalesce(nullif(btrim(p_designation), ''), 'Member'),
    coalesce(nullif(btrim(p_department), ''), 'Artificial Intelligence and Data Science'),
    p_bio,
    p_photo_url,
    'approved',
    true,
    auth.uid()
  )
  on conflict (id) do update set
    full_name = excluded.full_name,
    designation = excluded.designation,
    department = excluded.department,
    bio = coalesce(excluded.bio, public.profiles.bio),
    photo_url = coalesce(excluded.photo_url, public.profiles.photo_url),
    approval_status = 'approved',
    is_active = true,
    approved_by = auth.uid()
  returning * into v_profile;

  return v_profile;
end;
$$;

create or replace function public.admin_update_member_password_rpc(
  p_user_id uuid,
  p_new_password text
)
returns void
language plpgsql
security definer
as $$
begin
  if not public.is_leadership() then
    raise exception 'Permission denied: only Chairman, Vice-Chairman, or CEO can reset member passwords.' using errcode = '42501';
  end if;

  if p_new_password is null or length(btrim(p_new_password)) < 6 then
    raise exception 'Password must be at least 6 characters.';
  end if;

  update auth.users
  set encrypted_password = extensions.crypt(btrim(p_new_password), extensions.gen_salt('bf')),
      email_confirmed_at = coalesce(email_confirmed_at, now()),
      updated_at = now()
  where id = p_user_id;

  if not found then
    raise exception 'Auth account not found for this member.';
  end if;
end;
$$;

grant execute on function public.create_approved_member_rpc(text, text, text, text, text, text, text) to authenticated;
grant execute on function public.admin_update_member_password_rpc(uuid, text) to authenticated;

-- 13. Enable Supabase Realtime Replication
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'site_state', 'profiles', 'join_requests', 'live_chat',
    'projects', 'gallery_photos', 'posts', 'documents', 'company_settings',
    'contact_messages', 'notifications', 'activity_logs',
    'customer_requests', 'customer_request_messages'
  ] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end;
$$;
