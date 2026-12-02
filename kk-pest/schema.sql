-- KK Pest Control — combined office + field system
-- Run this in Supabase → SQL Editor. It is safe to run again: it also upgrades
-- an existing KK Pest Control Field installation without losing data.

create extension if not exists pgcrypto;

-- ───────── People ─────────
create table if not exists profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default '',
  role text not null default 'tech' check (role in ('tech','admin')),
  active boolean not null default false,
  created_at timestamptz not null default now()
);
alter table profiles add column if not exists phone text;
alter table profiles add column if not exists license_no text;   -- pest control licence / certificate
alter table profiles add column if not exists title text;        -- e.g. Team lead
alter table profiles add column if not exists color text;        -- colour on the office schedule

create or replace function is_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function is_active() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and active);
$$;

-- The very first account created becomes the owner/admin. Every later sign-up starts INACTIVE
-- until an admin approves it (the office system's "Add technician" form does that for you).
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare first_user boolean;
begin
  select not exists (select 1 from profiles) into first_user;
  insert into profiles (id, name, role, active)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email,'@',1)),
          case when first_user then 'admin' else 'tech' end, first_user);
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ───────── Commission rates (technicians are on base salary; this is commission only) ─────────
create table if not exists job_types (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  emoji text not null default '🛡️',
  rate numeric(10,2) not null default 0,
  per_building boolean not null default false,  -- true: rate is paid for EACH building serviced
  active boolean not null default true
);

-- ───────── Jobs (shared by the office system and the technician app) ─────────
create table if not exists jobs (
  id uuid primary key default gen_random_uuid(),
  client_name text not null,
  client_phone text,
  address text not null,
  lat double precision,
  lng double precision,
  scheduled_date date not null default current_date,
  tech_id uuid references profiles(id),
  job_type_id uuid references job_types(id),
  rate numeric(10,2) not null default 0,         -- snapshot of commission rate when job was created
  per_building boolean not null default false,   -- snapshot
  payment_method text,                           -- cash | transfer | qr | cheque | invoice
  payment_amount numeric(10,2),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','paid')),
  payment_verified boolean not null default false, -- admin ticks this after checking the proof
  review_status text not null default 'none' check (review_status in ('none','pending','approved','rejected')),
  review_bonus numeric(10,2) not null default 0, -- snapshot of the review incentive when job was created
  price numeric(10,2),
  notes text,
  status text not null default 'assigned',
  started_at timestamptz,
  finished_at timestamptz,
  report_text text,
  created_at timestamptz not null default now()
);
-- Office-system fields
alter table jobs add column if not exists job_no text;                 -- e.g. JOB-2026-0042
alter table jobs add column if not exists customer_id text;            -- office customer record
alter table jobs add column if not exists contract_id text;            -- office contract record
alter table jobs add column if not exists scheduled_time text;         -- HH:MM
alter table jobs add column if not exists service_type text;           -- Routine Service, Termite Treatment…
alter table jobs add column if not exists pests text[] not null default '{}';
alter table jobs add column if not exists report jsonb not null default '{}'::jsonb; -- digital service report
alter table jobs drop constraint if exists jobs_status_check;
alter table jobs add constraint jobs_status_check check (status in ('assigned','in_progress','done','cancelled'));

create table if not exists job_tasks (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references jobs(id) on delete cascade,
  label text not null,                       -- a treatment (Rodent control) or a building (Block A)
  emoji text not null default '✔️',
  done boolean not null default false,
  done_at timestamptz
);

create table if not exists job_photos (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references jobs(id) on delete cascade,
  path text not null,
  kind text not null default 'site' check (kind in ('site','report','payment','review')),
  caption text,
  created_at timestamptz not null default now()
);

create table if not exists locations (
  tech_id uuid primary key references profiles(id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  accuracy double precision,
  speed double precision,                    -- m/s from the phone GPS (null if unknown)
  heading double precision,
  job_id uuid,
  updated_at timestamptz not null default now()
);

-- Route history (one point per minute while clocked in) for the "today's route" view
create table if not exists location_log (
  id bigint generated always as identity primary key,
  tech_id uuid not null references profiles(id) on delete cascade,
  lat double precision not null, lng double precision not null,
  speed double precision,
  at timestamptz not null default now()
);
create index if not exists location_log_idx on location_log(tech_id, at desc);

create index if not exists jobs_tech_idx on jobs(tech_id, scheduled_date);
create index if not exists jobs_customer_idx on jobs(customer_id);
create index if not exists job_tasks_job_idx on job_tasks(job_id);
create index if not exists job_photos_job_idx on job_photos(job_id);

-- ───────── Office records: customers, stations, contracts, chemicals, quotations, invoices, settings ─────────
create table if not exists records (
  id text primary key,
  collection text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
create index if not exists records_collection_idx on records(collection);
create index if not exists records_customer_idx on records((data->>'customerId')) where collection = 'stations';

-- ───────── Stop technicians editing money / assignment / office fields ─────────
create or replace function lock_job_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then
    new.tech_id := old.tech_id; new.price := old.price; new.rate := old.rate; new.per_building := old.per_building; new.job_type_id := old.job_type_id;
    new.payment_verified := old.payment_verified; new.review_bonus := old.review_bonus;
    -- technicians can only move a review to 'pending'; approving/rejecting is admin only
    if new.review_status is distinct from old.review_status and new.review_status <> 'pending' then new.review_status := old.review_status; end if;
    if old.review_status = 'approved' then new.review_status := 'approved'; end if;
    -- once payment is verified it is frozen
    if old.payment_verified then new.payment_method := old.payment_method; new.payment_amount := old.payment_amount; new.payment_status := old.payment_status; end if;
    new.client_name := old.client_name; new.client_phone := old.client_phone;
    new.address := old.address; new.scheduled_date := old.scheduled_date; new.scheduled_time := old.scheduled_time;
    new.job_no := old.job_no; new.customer_id := old.customer_id; new.contract_id := old.contract_id;
    new.service_type := old.service_type; new.pests := old.pests; new.notes := old.notes;
    -- technicians cannot cancel or re-open jobs
    if new.status = 'cancelled' or old.status in ('done','cancelled') then new.status := old.status; end if;
    -- the office keeps these report keys (stock and invoice bookkeeping)
    new.report := coalesce(new.report, '{}'::jsonb) - 'stockDeducted' - 'invoiceId'
      || jsonb_strip_nulls(jsonb_build_object('stockDeducted', old.report->'stockDeducted', 'invoiceId', old.report->'invoiceId'));
  end if;
  return new;
end $$;
drop trigger if exists lock_job_fields_t on jobs;
create trigger lock_job_fields_t before update on jobs for each row execute function lock_job_fields();

create or replace function lock_task_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then
    new.job_id := old.job_id; new.label := old.label;
  end if;
  return new;
end $$;
drop trigger if exists lock_task_fields_t on job_tasks;
create trigger lock_task_fields_t before update on job_tasks for each row execute function lock_task_fields();

-- ───────── Face clock-in / attendance ─────────
create table if not exists face_profiles (
  tech_id uuid primary key references profiles(id) on delete cascade,
  descriptor jsonb not null,                 -- 128-number face template (not a photo)
  photo_path text,                           -- enrolment photo, so you can confirm it is the right person
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  consented_at timestamptz not null default now(),
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists attendance (
  id uuid primary key default gen_random_uuid(),
  tech_id uuid not null references profiles(id) on delete cascade,
  kind text not null check (kind in ('in','out')),
  at timestamptz not null default now(),
  lat double precision, lng double precision, accuracy double precision,
  match_distance double precision,           -- lower = closer match (0 identical)
  liveness_ok boolean not null default false,
  method text not null default 'face' check (method in ('face','manual')),
  status text not null default 'ok' check (status in ('ok','pending','rejected')),
  selfie_path text,
  note text
);
create index if not exists attendance_idx on attendance(tech_id, at desc);

-- Technicians cannot approve their own face or their own attendance
create or replace function guard_face_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then new.status := 'pending'; new.approved_at := null; end if;
  return new;
end $$;
drop trigger if exists guard_face_profile_t on face_profiles;
create trigger guard_face_profile_t before insert or update on face_profiles for each row execute function guard_face_profile();

create or replace function guard_attendance() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then
    new.at := now();
    if new.method = 'manual' or new.liveness_ok is not true or new.match_distance is null or new.match_distance > 0.5
       or not exists (select 1 from face_profiles f where f.tech_id = new.tech_id and f.status = 'approved')
    then new.status := 'pending'; else new.status := 'ok'; end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_attendance_t on attendance;
create trigger guard_attendance_t before insert on attendance for each row execute function guard_attendance();

-- ───────── Row level security ─────────
alter table profiles      enable row level security;
alter table job_types     enable row level security;
alter table jobs          enable row level security;
alter table job_tasks     enable row level security;
alter table job_photos    enable row level security;
alter table locations     enable row level security;
alter table face_profiles enable row level security;
alter table attendance    enable row level security;
alter table location_log  enable row level security;
alter table records       enable row level security;

drop policy if exists "profiles read" on profiles;
drop policy if exists "profiles admin" on profiles;
create policy "profiles read"   on profiles for select to authenticated using (true);
create policy "profiles admin"  on profiles for all    to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "job_types read" on job_types;
drop policy if exists "job_types admin" on job_types;
create policy "job_types read"  on job_types for select to authenticated using (true);
create policy "job_types admin" on job_types for all    to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "jobs read" on jobs;
drop policy if exists "jobs update" on jobs;
drop policy if exists "jobs admin write" on jobs;
drop policy if exists "jobs admin delete" on jobs;
create policy "jobs read"   on jobs for select to authenticated using (tech_id = auth.uid() or is_admin());
create policy "jobs update" on jobs for update to authenticated using (tech_id = auth.uid() or is_admin());
create policy "jobs admin write" on jobs for insert to authenticated with check (is_admin());
create policy "jobs admin delete" on jobs for delete to authenticated using (is_admin());

drop policy if exists "job_tasks read" on job_tasks;
drop policy if exists "job_tasks update" on job_tasks;
drop policy if exists "job_tasks admin insert" on job_tasks;
drop policy if exists "job_tasks admin delete" on job_tasks;
create policy "job_tasks read" on job_tasks for select to authenticated
  using (is_admin() or exists (select 1 from jobs j where j.id = job_id and j.tech_id = auth.uid()));
create policy "job_tasks update" on job_tasks for update to authenticated
  using (is_admin() or exists (select 1 from jobs j where j.id = job_id and j.tech_id = auth.uid()));
create policy "job_tasks admin insert" on job_tasks for insert to authenticated with check (is_admin());
create policy "job_tasks admin delete" on job_tasks for delete to authenticated using (is_admin());

drop policy if exists "job_photos read" on job_photos;
drop policy if exists "job_photos insert" on job_photos;
drop policy if exists "job_photos admin delete" on job_photos;
create policy "job_photos read" on job_photos for select to authenticated
  using (is_admin() or exists (select 1 from jobs j where j.id = job_id and j.tech_id = auth.uid()));
create policy "job_photos insert" on job_photos for insert to authenticated
  with check (is_admin() or exists (select 1 from jobs j where j.id = job_id and j.tech_id = auth.uid()));
create policy "job_photos admin delete" on job_photos for delete to authenticated using (is_admin());

drop policy if exists "face own read" on face_profiles;
drop policy if exists "face own insert" on face_profiles;
drop policy if exists "face own update" on face_profiles;
drop policy if exists "face admin" on face_profiles;
create policy "face own read"   on face_profiles for select to authenticated using (tech_id = auth.uid());
create policy "face own insert" on face_profiles for insert to authenticated with check (tech_id = auth.uid() and is_active());
create policy "face own update" on face_profiles for update to authenticated using (tech_id = auth.uid() and status <> 'approved');
create policy "face admin"      on face_profiles for all    to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "attendance own read" on attendance;
drop policy if exists "attendance own insert" on attendance;
drop policy if exists "attendance admin" on attendance;
create policy "attendance own read"   on attendance for select to authenticated using (tech_id = auth.uid());
create policy "attendance own insert" on attendance for insert to authenticated with check (tech_id = auth.uid() and is_active());
create policy "attendance admin"      on attendance for all    to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "log own insert" on location_log;
drop policy if exists "log admin read" on location_log;
drop policy if exists "log admin delete" on location_log;
create policy "log own insert" on location_log for insert to authenticated with check (tech_id = auth.uid() and is_active());
create policy "log admin read" on location_log for select to authenticated using (is_admin());
create policy "log admin delete" on location_log for delete to authenticated using (is_admin());

drop policy if exists "locations own" on locations;
drop policy if exists "locations admin" on locations;
create policy "locations own"   on locations for all    to authenticated using (tech_id = auth.uid() and is_active()) with check (tech_id = auth.uid() and is_active());
create policy "locations admin" on locations for select to authenticated using (is_admin());

-- Office records are admin-only, except that active technicians can read the monitoring
-- stations and chemical list they need to fill in a service report.
drop policy if exists "records admin" on records;
drop policy if exists "records tech read" on records;
create policy "records admin"     on records for all    to authenticated using (is_admin()) with check (is_admin());
create policy "records tech read" on records for select to authenticated using (is_active() and collection in ('stations','chemicals'));

-- ───────── Photo storage (private bucket) ─────────
insert into storage.buckets (id, name, public) values ('job-photos','job-photos', false)
on conflict (id) do nothing;

drop policy if exists "photos upload" on storage.objects;
drop policy if exists "photos read" on storage.objects;
create policy "photos upload" on storage.objects for insert to authenticated with check (bucket_id = 'job-photos' and is_active());
create policy "photos read"   on storage.objects for select to authenticated using (bucket_id = 'job-photos');

-- ───────── Live updates for the office live map ─────────
do $$
declare t text;
begin
  foreach t in array array['locations','jobs','job_tasks','attendance'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table %I', t);
    end if;
  end loop;
end $$;

-- ───────── Commission rates (edit later in the office system → Technicians & rates) ─────────
insert into job_types (name, emoji, rate, per_building)
select v.name, v.emoji, v.rate, v.per_building from (values
  ('Standard job',            '🛡️', 2::numeric, false),   -- RM2 per job completed
  ('Fogging',                 '💨', 5::numeric, false),   -- RM5 per job completed
  ('Pulapol (per building)',  '🏢', 2::numeric, true)     -- RM2 for each building serviced
) as v(name, emoji, rate, per_building)
where not exists (select 1 from job_types);

-- ───────── Optional: keep route history for 30 days only (good privacy practice) ─────────
-- Enable the pg_cron extension (Database → Extensions), then run:
-- select cron.schedule('purge-location-log', '0 3 * * *', $$delete from location_log where at < now() - interval '30 days'$$);
