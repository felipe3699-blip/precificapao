-- ============================================================
-- PRECIFICAPÃO — Schema Supabase
-- Execute este arquivo no SQL Editor do seu projeto Supabase:
-- https://supabase.com/dashboard → SQL Editor → New query
-- ============================================================

-- Tabela principal: armazena todos os dados do usuário como JSON
create table if not exists public.user_data (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  ingredientes jsonb not null default '[]'::jsonb,
  receitas     jsonb not null default '[]'::jsonb,
  alertas      jsonb not null default '[]'::jsonb,
  config       jsonb not null default '{}'::jsonb,
  updated_at   timestamptz not null default now()
);

-- Row Level Security: cada usuário acessa APENAS os próprios dados
alter table public.user_data enable row level security;

create policy "Usuário acessa apenas seus dados"
  on public.user_data
  for all
  using  (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Função auxiliar: atualiza o timestamp automaticamente
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_user_data_updated_at
  before update on public.user_data
  for each row execute procedure public.set_updated_at();
