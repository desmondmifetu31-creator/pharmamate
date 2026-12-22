-- Pharmamate Supabase Database Schema + Row Level Security (RLS)
-- Paste this entire script into: Supabase Dashboard -> SQL Editor -> New query -> Run

create table if not exists public.profiles (
  uid uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Pharmamate Member',
  email text not null default '',
  pharmacy_name text not null default '',
  license_number text not null default '',
  phone_number text not null default '',
  care_code text not null unique,
  preferred_workspace text not null default 'patient' check (preferred_workspace in ('patient', 'pharmacist')),
  role_locked boolean not null default true,
  notifications_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.care_codes (
  code text primary key,
  patient_id uuid not null references auth.users(id) on delete cascade,
  display_label text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.prescriptions (
  rx_id text primary key,
  rx_number text not null,
  pharmacist_id uuid not null references auth.users(id) on delete cascade,
  pharmacist_name text not null default 'Pharmacist',
  pharmacy_name text not null default 'Pharmamate Clinical Pharmacy',
  pharmacist_phone text not null default '',
  patient_id uuid not null references auth.users(id) on delete cascade,
  patient_name text not null default 'Patient',
  patient_care_code text not null,
  patient_phone text not null default '',
  medication_name text not null,
  generic_name text not null default '',
  dosage text not null,
  form text not null default 'tablet',
  frequency text not null default 'once_daily',
  times_of_day text[] not null default array['08:00']::text[],
  duration_days integer not null default 7 check (duration_days between 1 and 365),
  start_date text not null,
  end_date text not null,
  with_food text not null default 'anytime',
  instructions text not null default '',
  warnings text not null default '',
  refills_total integer not null default 0 check (refills_total between 0 and 12),
  refills_used integer not null default 0 check (refills_used >= 0),
  status text not null default 'active' check (status in ('active', 'paused', 'completed', 'discontinued')),
  total_doses integer not null default 0,
  doses_taken integer not null default 0 check (doses_taken >= 0),
  doses_missed integer not null default 0 check (doses_missed >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.dose_logs (
  rx_id text not null references public.prescriptions(rx_id) on delete cascade,
  dose_id text not null,
  patient_id uuid not null references auth.users(id) on delete cascade,
  pharmacist_id uuid not null references auth.users(id) on delete cascade,
  medication_name text not null,
  dosage text not null,
  scheduled_date text not null,
  scheduled_time text not null,
  status text not null check (status in ('taken', 'missed', 'skipped')),
  note text not null default '',
  recorded_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (rx_id, dose_id)
);

create table if not exists public.rx_messages (
  message_id text primary key,
  rx_id text not null references public.prescriptions(rx_id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  sender_name text not null default 'Member',
  sender_role text not null check (sender_role in ('patient', 'pharmacist')),
  patient_id uuid not null references auth.users(id) on delete cascade,
  pharmacist_id uuid not null references auth.users(id) on delete cascade,
  body text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.refill_requests (
  req_id text primary key,
  rx_id text not null references public.prescriptions(rx_id) on delete cascade,
  rx_number text not null,
  medication_name text not null,
  patient_id uuid not null references auth.users(id) on delete cascade,
  patient_name text not null default 'Patient',
  pharmacist_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  patient_note text not null default '',
  pharmacist_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Indexes for fast workspace queries
create index if not exists idx_prescriptions_patient on public.prescriptions (patient_id, created_at desc);
create index if not exists idx_prescriptions_pharmacist on public.prescriptions (pharmacist_id, created_at desc);
create index if not exists idx_dose_logs_rx on public.dose_logs (rx_id, scheduled_date desc);
create index if not exists idx_dose_logs_patient on public.dose_logs (patient_id);
create index if not exists idx_dose_logs_pharmacist on public.dose_logs (pharmacist_id);
create index if not exists idx_rx_messages_rx on public.rx_messages (rx_id, created_at asc);
create index if not exists idx_refill_requests_patient on public.refill_requests (patient_id, created_at desc);
create index if not exists idx_refill_requests_pharmacist on public.refill_requests (pharmacist_id, created_at desc);

-- Enable Row Level Security (RLS) on every table
alter table public.profiles enable row level security;
alter table public.care_codes enable row level security;
alter table public.prescriptions enable row level security;
alter table public.dose_logs enable row level security;
alter table public.rx_messages enable row level security;
alter table public.refill_requests enable row level security;

-- PROFILES policies
drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile" on public.profiles
  for select using (auth.uid() = uid);

drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile" on public.profiles
  for insert with check (auth.uid() = uid);

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles
  for update using (auth.uid() = uid) with check (auth.uid() = uid);

-- CARE_CODES policies
drop policy if exists "Authenticated users look up care codes" on public.care_codes;
create policy "Authenticated users look up care codes" on public.care_codes
  for select to authenticated using (true);

drop policy if exists "Users insert own care code" on public.care_codes;
create policy "Users insert own care code" on public.care_codes
  for insert with check (auth.uid() = patient_id);

drop policy if exists "Users update own care code" on public.care_codes;
create policy "Users update own care code" on public.care_codes
  for update using (auth.uid() = patient_id) with check (auth.uid() = patient_id);

-- PRESCRIPTIONS policies
drop policy if exists "Patient or pharmacist read prescription" on public.prescriptions;
create policy "Patient or pharmacist read prescription" on public.prescriptions
  for select using (auth.uid() = patient_id or auth.uid() = pharmacist_id);

drop policy if exists "Pharmacist creates prescription" on public.prescriptions;
create policy "Pharmacist creates prescription" on public.prescriptions
  for insert with check (auth.uid() = pharmacist_id);

drop policy if exists "Patient or pharmacist updates prescription" on public.prescriptions;
create policy "Patient or pharmacist updates prescription" on public.prescriptions
  for update using (auth.uid() = patient_id or auth.uid() = pharmacist_id)
  with check (auth.uid() = patient_id or auth.uid() = pharmacist_id);

-- DOSE_LOGS policies
drop policy if exists "Patient or pharmacist read dose logs" on public.dose_logs;
create policy "Patient or pharmacist read dose logs" on public.dose_logs
  for select using (auth.uid() = patient_id or auth.uid() = pharmacist_id);

drop policy if exists "Patient or pharmacist insert dose log" on public.dose_logs;
create policy "Patient or pharmacist insert dose log" on public.dose_logs
  for insert with check (auth.uid() = patient_id or auth.uid() = pharmacist_id);

drop policy if exists "Patient or pharmacist update dose log" on public.dose_logs;
create policy "Patient or pharmacist update dose log" on public.dose_logs
  for update using (auth.uid() = patient_id or auth.uid() = pharmacist_id)
  with check (auth.uid() = patient_id or auth.uid() = pharmacist_id);

-- RX_MESSAGES policies
drop policy if exists "Patient or pharmacist read messages" on public.rx_messages;
create policy "Patient or pharmacist read messages" on public.rx_messages
  for select using (auth.uid() = patient_id or auth.uid() = pharmacist_id);

drop policy if exists "Sender inserts own message" on public.rx_messages;
create policy "Sender inserts own message" on public.rx_messages
  for insert with check (
    auth.uid() = sender_id
    and (auth.uid() = patient_id or auth.uid() = pharmacist_id)
  );

drop policy if exists "Participant marks message read" on public.rx_messages;
create policy "Participant marks message read" on public.rx_messages
  for update using (auth.uid() = patient_id or auth.uid() = pharmacist_id)
  with check (auth.uid() = patient_id or auth.uid() = pharmacist_id);

-- REFILL_REQUESTS policies
drop policy if exists "Patient or pharmacist read refills" on public.refill_requests;
create policy "Patient or pharmacist read refills" on public.refill_requests
  for select using (auth.uid() = patient_id or auth.uid() = pharmacist_id);

drop policy if exists "Patient creates refill request" on public.refill_requests;
create policy "Patient creates refill request" on public.refill_requests
  for insert with check (auth.uid() = patient_id);

drop policy if exists "Pharmacist updates refill request" on public.refill_requests;
create policy "Pharmacist updates refill request" on public.refill_requests
  for update using (auth.uid() = pharmacist_id) with check (auth.uid() = pharmacist_id);

-- Atomic RPC for pharmacist approving/declining a refill request
create or replace function public.resolve_refill_request(
  p_req_id text,
  p_decision text,
  p_note text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.refill_requests%rowtype;
begin
  if p_decision not in ('approved', 'declined') then
    raise exception 'Invalid refill decision';
  end if;

  select * into v_req from public.refill_requests where req_id = p_req_id for update;
  if not found then
    raise exception 'Refill request not found';
  end if;
  if v_req.pharmacist_id <> auth.uid() then
    raise exception 'Not authorized to resolve this refill request';
  end if;

  update public.refill_requests
    set status = p_decision,
        pharmacist_note = left(coalesce(p_note, ''), 400),
        updated_at = now()
    where req_id = p_req_id;

  if p_decision = 'approved' and v_req.status <> 'approved' then
    update public.prescriptions
      set refills_used = refills_used + 1,
          updated_at = now()
      where rx_id = v_req.rx_id;
  end if;
end;
$$;

grant usage on schema public to authenticated;
grant select, insert, update on public.profiles, public.care_codes, public.prescriptions, public.dose_logs, public.rx_messages, public.refill_requests to authenticated;
grant execute on function public.resolve_refill_request(text, text, text) to authenticated;

-- Enable live Realtime updates for Pharmamate tables
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'prescriptions'
  ) then
    alter publication supabase_realtime add table public.prescriptions;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'dose_logs'
  ) then
    alter publication supabase_realtime add table public.dose_logs;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'rx_messages'
  ) then
    alter publication supabase_realtime add table public.rx_messages;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'refill_requests'
  ) then
    alter publication supabase_realtime add table public.refill_requests;
  end if;
end $$;
