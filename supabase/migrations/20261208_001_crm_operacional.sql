create extension if not exists pgcrypto with schema extensions;

create table if not exists public.crm_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  display_name text not null,
  password_hash text not null,
  is_active boolean not null default true,
  must_change_password boolean not null default true,
  login_failures integer not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.crm_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.crm_users(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);

create table if not exists public.crm_clients (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.crm_users(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 180),
  document text, phone text, email text, institution text,
  status text not null default 'em_andamento'
    check (status in ('novo','em_andamento','aguardando','finalizado','arquivado')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.crm_tasks (
  id uuid primary key default gen_ran¶»§q«^