-- DocuMind: Row Level Security and privilege checks.
--
-- Run in the Supabase SQL Editor (or psql as `postgres`) AFTER the migrations are applied.
-- The script creates throwaway users and workspaces, runs every check as the
-- `authenticated` / `anon` roles (the same roles the browser uses), deletes the
-- fixtures and returns one row per check. Every row must say PASS.
--
-- Users:  A = owner of workspace A, B = owner of workspace B, C = member (not owner) of workspace A.

create temp table if not exists rls_results (n int, check_name text, result text, detail text);
truncate rls_results;

do $$
declare
  user_a constant uuid := '00000000-0000-4000-a000-00000000000a';
  user_b constant uuid := '00000000-0000-4000-a000-00000000000b';
  user_c constant uuid := '00000000-0000-4000-a000-00000000000c';
  ws_a   constant uuid := '00000000-0000-4000-b000-00000000000a';
  ws_b   constant uuid := '00000000-0000-4000-b000-00000000000b';
  doc_a  constant uuid := '00000000-0000-4000-c000-00000000000a';
  doc_b  constant uuid := '00000000-0000-4000-c000-00000000000b';
  conv_a constant uuid := '00000000-0000-4000-d000-00000000000a';
  conv_b constant uuid := '00000000-0000-4000-d000-00000000000b';

  names   text[]    := '{}';
  oks     boolean[] := '{}';
  details text[]    := '{}';
  n       bigint;
  ok      boolean;
  detail  text;
begin
  -- -------------------------------------------------------------------------
  -- Fixtures (as postgres)
  -- -------------------------------------------------------------------------
  delete from public.workspaces where id in (ws_a, ws_b);
  delete from auth.users where id in (user_a, user_b, user_c);

  insert into auth.users (id, instance_id, aud, role, email)
  values (user_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-a@documind.test'),
         (user_b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-b@documind.test'),
         (user_c, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-c@documind.test');

  insert into public.workspaces (id, name) values (ws_a, 'RLS test A'), (ws_b, 'RLS test B');
  insert into public.workspace_members (workspace_id, user_id, role)
  values (ws_a, user_a, 'owner'), (ws_b, user_b, 'owner'), (ws_a, user_c, 'member');

  insert into public.documents (id, workspace_id, name, kind, size_bytes, storage_path, status)
  values (doc_a, ws_a, 'a.txt', 'txt', 1, 'test/a.txt', 'ready'),
         (doc_b, ws_b, 'b.txt', 'txt', 1, 'test/b.txt', 'ready');

  insert into public.chunks (workspace_id, document_id, chunk_index, content, embedding)
  values (ws_a, doc_a, 0, 'chunk a', array_fill(0.1::real, array[1536])::extensions.vector),
         (ws_b, doc_b, 0, 'chunk b', array_fill(0.1::real, array[1536])::extensions.vector);

  insert into public.conversations (id, workspace_id, source, user_id)
  values (conv_a, ws_a, 'app', user_a), (conv_b, ws_b, 'app', user_b);
  insert into public.messages (conversation_id, workspace_id, role, content)
  values (conv_a, ws_a, 'user', 'question a'), (conv_b, ws_b, 'user', 'question b');

  -- -------------------------------------------------------------------------
  -- Isolation between tenants (user A vs workspace B)
  -- -------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', user_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select count(*) into n from public.workspaces;
  names := names || 'A sees exactly one workspace (its own)'; oks := oks || (n = 1); details := details || format('%s visible', n);

  select count(*) into n from public.workspaces where id = ws_b;
  names := names || 'A cannot see workspace B'; oks := oks || (n = 0); details := details || format('%s visible', n);

  select count(*) into n from public.documents where workspace_id = ws_a;
  names := names || 'A sees its own documents (sanity)'; oks := oks || (n = 1); details := details || format('%s visible', n);

  select count(*) into n from public.documents where workspace_id = ws_b;
  names := names || 'A cannot see documents of B'; oks := oks || (n = 0); details := details || format('%s visible', n);

  select count(*) into n from public.conversations where workspace_id = ws_b;
  names := names || 'A cannot see conversations of B'; oks := oks || (n = 0); details := details || format('%s visible', n);

  select count(*) into n from public.messages where workspace_id = ws_b;
  names := names || 'A cannot see messages of B'; oks := oks || (n = 0); details := details || format('%s visible', n);

  select count(*) into n from public.workspace_members where workspace_id = ws_b;
  names := names || 'A cannot see members of B'; oks := oks || (n = 0); details := details || format('%s visible', n);

  update public.workspaces set name = 'hacked' where id = ws_b;
  get diagnostics n = row_count;
  names := names || 'A cannot update workspace B'; oks := oks || (n = 0); details := details || format('%s rows updated', n);

  -- -------------------------------------------------------------------------
  -- Owner privileges: settings yes, billing columns no
  -- -------------------------------------------------------------------------
  update public.workspaces set name = 'RLS test A (renamed)' where id = ws_a;
  get diagnostics n = row_count;
  names := names || 'Owner A can rename workspace A (sanity)'; oks := oks || (n = 1); details := details || format('%s rows updated', n);

  begin
    update public.workspaces set plan = 'pro' where id = ws_a;
    ok := false; detail := 'update succeeded';
  exception when insufficient_privilege then
    ok := true; detail := sqlerrm;
  end;
  names := names || 'Owner A cannot update plan'; oks := oks || ok; details := details || detail;

  begin
    update public.workspaces set stripe_customer_id = 'cus_fake' where id = ws_a;
    ok := false; detail := 'update succeeded';
  exception when insufficient_privilege then
    ok := true; detail := sqlerrm;
  end;
  names := names || 'Owner A cannot update stripe_customer_id'; oks := oks || ok; details := details || detail;

  -- -------------------------------------------------------------------------
  -- Server-only data: chunks, match_chunks, direct writes
  -- -------------------------------------------------------------------------
  begin
    select count(*) into n from public.chunks;
    ok := (n = 0); detail := format('%s chunks visible', n);
  exception when insufficient_privilege then
    ok := true; detail := sqlerrm;
  end;
  names := names || 'authenticated cannot read chunks'; oks := oks || ok; details := details || detail;

  begin
    perform * from public.match_chunks(ws_a, array_fill(0.1::real, array[1536])::extensions.vector, 6);
    ok := false; detail := 'match_chunks executed';
  exception when insufficient_privilege then
    ok := true; detail := sqlerrm;
  end;
  names := names || 'authenticated cannot execute match_chunks'; oks := oks || ok; details := details || detail;

  begin
    insert into public.documents (workspace_id, name, kind, size_bytes, storage_path)
    values (ws_a, 'x.txt', 'txt', 1, 'x');
    ok := false; detail := 'insert succeeded';
  exception when insufficient_privilege then
    ok := true; detail := sqlerrm;
  end;
  names := names || 'authenticated cannot insert documents directly'; oks := oks || ok; details := details || detail;

  begin
    insert into public.workspace_members (workspace_id, user_id, role) values (ws_b, user_a, 'owner');
    ok := false; detail := 'insert succeeded';
  exception when insufficient_privilege then
    ok := true; detail := sqlerrm;
  end;
  names := names || 'A cannot add itself to workspace B'; oks := oks || ok; details := details || detail;

  reset role;

  -- -------------------------------------------------------------------------
  -- Member (not owner) cannot change workspace settings
  -- -------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', user_c, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select count(*) into n from public.workspaces where id = ws_a;
  names := names || 'Member C can read workspace A (sanity)'; oks := oks || (n = 1); details := details || format('%s visible', n);

  update public.workspaces set name = 'renamed by member', widget_enabled = false where id = ws_a;
  get diagnostics n = row_count;
  names := names || 'Member C cannot update workspace A'; oks := oks || (n = 0); details := details || format('%s rows updated', n);

  reset role;

  -- -------------------------------------------------------------------------
  -- Anonymous visitors see nothing
  -- -------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  set local role anon;

  begin
    select count(*) into n from public.workspaces;
    ok := (n = 0); detail := format('%s visible', n);
  exception when insufficient_privilege then
    ok := true; detail := sqlerrm;
  end;
  names := names || 'anon cannot read workspaces'; oks := oks || ok; details := details || detail;

  begin
    select count(*) into n from public.messages;
    ok := (n = 0); detail := format('%s visible', n);
  exception when insufficient_privilege then
    ok := true; detail := sqlerrm;
  end;
  names := names || 'anon cannot read messages'; oks := oks || ok; details := details || detail;

  reset role;
  perform set_config('request.jwt.claims', '', true);

  -- -------------------------------------------------------------------------
  -- Cleanup (cascades to members, documents, chunks, conversations, messages)
  -- -------------------------------------------------------------------------
  delete from public.workspaces where id in (ws_a, ws_b);
  delete from auth.users where id in (user_a, user_b, user_c);

  insert into rls_results (n, check_name, result, detail)
  select i, names[i], case when oks[i] then 'PASS' else 'FAIL' end, details[i]
  from generate_subscripts(names, 1) as i;
end;
$$;

select n, check_name, result, detail from rls_results order by n;
