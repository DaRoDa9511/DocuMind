-- DocuMind: initial schema
-- Multi-tenant workspaces, documents + vector chunks, conversations, analytics-ready messages.

create extension if not exists vector with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.workspaces (
  id                     uuid primary key default gen_random_uuid(),
  name                   text not null check (char_length(name) between 1 and 80),
  plan                   text not null default 'free' check (plan in ('free', 'pro')),
  stripe_customer_id     text unique,
  stripe_subscription_id text,
  widget_key             text not null unique default encode(extensions.gen_random_bytes(18), 'hex'),
  widget_enabled         boolean not null default true,
  allowed_domains        text[] not null default '{}',
  assistant_name         text not null default 'Assistant' check (char_length(assistant_name) between 1 and 40),
  welcome_message        text not null default 'Hi! Ask me anything about our documentation.'
                         check (char_length(welcome_message) <= 300),
  created_at             timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces on delete cascade,
  user_id      uuid not null references auth.users on delete cascade,
  role         text not null default 'member' check (role in ('owner', 'member')),
  created_at   timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index workspace_members_user_idx on public.workspace_members (user_id);

create table public.documents (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  name         text not null,
  kind         text not null check (kind in ('pdf', 'docx', 'txt', 'md')),
  size_bytes   integer not null,
  storage_path text not null,
  status       text not null default 'processing' check (status in ('processing', 'ready', 'failed')),
  page_count   integer,
  chunk_count  integer not null default 0,
  error        text,
  created_by   uuid references auth.users on delete set null,
  created_at   timestamptz not null default now()
);
create index documents_workspace_idx on public.documents (workspace_id, created_at desc);

create table public.chunks (
  id           bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces on delete cascade,
  document_id  uuid not null references public.documents on delete cascade,
  chunk_index  integer not null,
  page         integer,
  content      text not null,
  embedding    extensions.vector(1536) not null
);
create index chunks_workspace_idx on public.chunks (workspace_id);
create index chunks_embedding_idx on public.chunks
  using hnsw (embedding extensions.vector_cosine_ops);

create table public.conversations (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  source       text not null check (source in ('app', 'widget')),
  user_id      uuid references auth.users on delete set null,
  created_at   timestamptz not null default now()
);
create index conversations_workspace_idx on public.conversations (workspace_id, created_at desc);

create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations on delete cascade,
  workspace_id    uuid not null references public.workspaces on delete cascade,
  role            text not null check (role in ('user', 'assistant')),
  content         text not null default '',
  citations       jsonb not null default '[]'::jsonb,
  top_similarity  real,
  answered        boolean,
  feedback        smallint check (feedback in (-1, 1)),
  created_at      timestamptz not null default now()
);
create index messages_conversation_idx on public.messages (conversation_id, created_at);
create index messages_workspace_idx on public.messages (workspace_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Helpers (security definer so policies don't recurse through RLS)
-- ---------------------------------------------------------------------------

create or replace function public.is_member(ws uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.workspace_members
    where workspace_id = ws and user_id = auth.uid()
  );
$$;

create or replace function public.is_owner(ws uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.workspace_members
    where workspace_id = ws and user_id = auth.uid() and role = 'owner'
  );
$$;

-- Creates a workspace and makes the caller its owner in one step.
create or replace function public.create_workspace(p_name text)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  ws uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  insert into public.workspaces (name) values (trim(p_name)) returning id into ws;
  insert into public.workspace_members (workspace_id, user_id, role) values (ws, auth.uid(), 'owner');
  return ws;
end;
$$;

-- Vector search, scoped to one workspace. Called only by the server (service role).
create or replace function public.match_chunks(
  p_workspace_id uuid,
  p_embedding    extensions.vector(1536),
  p_match_count  integer default 6
)
returns table (
  id            bigint,
  document_id   uuid,
  document_name text,
  page          integer,
  content       text,
  similarity    double precision
)
language sql stable
set search_path = public, extensions
as $$
  select c.id, c.document_id, d.name, c.page, c.content,
         1 - (c.embedding <=> p_embedding) as similarity
  from public.chunks c
  join public.documents d on d.id = c.document_id
  where c.workspace_id = p_workspace_id
    and d.status = 'ready'
  order by c.embedding <=> p_embedding
  limit p_match_count;
$$;

revoke all on function public.create_workspace(text) from public, anon;
grant execute on function public.create_workspace(text) to authenticated;
revoke all on function public.match_chunks(uuid, extensions.vector, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.workspaces        enable row level security;
alter table public.workspace_members enable row level security;
alter table public.documents         enable row level security;
alter table public.chunks            enable row level security;
alter table public.conversations     enable row level security;
alter table public.messages          enable row level security;

create policy "members read workspace"   on public.workspaces for select using (public.is_member(id));
create policy "owners update workspace"  on public.workspaces for update using (public.is_owner(id)) with check (public.is_owner(id));

-- Owners may only edit settings columns; plan and Stripe fields are written by the server.
revoke update on public.workspaces from authenticated;
grant update (name, widget_enabled, allowed_domains, assistant_name, welcome_message)
  on public.workspaces to authenticated;

create policy "members read members"     on public.workspace_members for select using (public.is_member(workspace_id));
create policy "members read documents"   on public.documents for select using (public.is_member(workspace_id));
create policy "members read conversations" on public.conversations for select using (public.is_member(workspace_id));
create policy "members read messages"    on public.messages for select using (public.is_member(workspace_id));
-- chunks: no policies on purpose. Only the server (service role) reads and writes them.
-- Inserts, uploads and deletions go through API routes that check membership first.

-- ---------------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit)
values ('documents', 'documents', false, 10485760)
on conflict (id) do nothing;
-- No storage policies: files are uploaded and removed by the server only.
