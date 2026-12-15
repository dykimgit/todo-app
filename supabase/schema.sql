-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 하세요. (다시 실행해도 안전합니다)
-- 사용자 계정은 Supabase Auth(auth.users)가 관리하므로 여기서는 만들지 않습니다.

-- 1) 표 ---------------------------------------------------------------------
create table if not exists public.todos (
  id           bigint generated always as identity primary key,
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title        text not null check (char_length(title) between 1 and 200),
  is_done      boolean not null default false,
  due_date     date,
  created_at   timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.tags (
  id      bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name    text not null check (char_length(name) between 1 and 30),
  unique (user_id, name)
);

create table if not exists public.todo_tags (
  todo_id bigint not null references public.todos(id) on delete cascade,
  tag_id  bigint not null references public.tags(id)  on delete cascade,
  primary key (todo_id, tag_id)
);

create index if not exists todos_user_id_idx on public.todos (user_id);
create index if not exists tags_user_id_idx  on public.tags (user_id);
create index if not exists todo_tags_tag_idx on public.todo_tags (tag_id);

-- 2) RLS 켜기 ---------------------------------------------------------------
alter table public.todos     enable row level security;
alter table public.tags      enable row level security;
alter table public.todo_tags enable row level security;

-- 3) 권한: 로그인한 사용자(authenticated)만. 비로그인(anon)은 아무것도 못 함 -------
revoke all on public.todos, public.tags, public.todo_tags from anon;
grant select, insert, update, delete on public.todos, public.tags, public.todo_tags to authenticated;

-- 4) RLS 정책: 자기 행만 ------------------------------------------------------
drop policy if exists todos_select on public.todos;
drop policy if exists todos_insert on public.todos;
drop policy if exists todos_update on public.todos;
drop policy if exists todos_delete on public.todos;
create policy todos_select on public.todos for select to authenticated using ((select auth.uid()) = user_id);
create policy todos_insert on public.todos for insert to authenticated with check ((select auth.uid()) = user_id);
create policy todos_update on public.todos for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy todos_delete on public.todos for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists tags_select on public.tags;
drop policy if exists tags_insert on public.tags;
drop policy if exists tags_update on public.tags;
drop policy if exists tags_delete on public.tags;
create policy tags_select on public.tags for select to authenticated using ((select auth.uid()) = user_id);
create policy tags_insert on public.tags for insert to authenticated with check ((select auth.uid()) = user_id);
create policy tags_update on public.tags for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy tags_delete on public.tags for delete to authenticated using ((select auth.uid()) = user_id);

-- 연결 표: 내 할 일과 내 태그끼리만 연결/조회/삭제 가능 (서브쿼리에도 위 RLS가 적용됨)
drop policy if exists todo_tags_select on public.todo_tags;
drop policy if exists todo_tags_insert on public.todo_tags;
drop policy if exists todo_tags_delete on public.todo_tags;
create policy todo_tags_select on public.todo_tags for select to authenticated
  using (exists (select 1 from public.todos t where t.id = todo_id));
create policy todo_tags_insert on public.todo_tags for insert to authenticated
  with check (exists (select 1 from public.todos t where t.id = todo_id)
          and exists (select 1 from public.tags g  where g.id = tag_id));
create policy todo_tags_delete on public.todo_tags for delete to authenticated
  using (exists (select 1 from public.todos t where t.id = todo_id));

-- 5) 한 번에 처리하는 함수 (security invoker = 호출한 사용자의 권한/RLS로 실행) -------
create or replace function public.add_todo(p_title text, p_due date, p_tags text[])
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id     bigint;
  v_name   text;
  v_tag_id bigint;
begin
  insert into public.todos (title, due_date) values (p_title, p_due) returning id into v_id;
  foreach v_name in array coalesce(p_tags, '{}') loop
    insert into public.tags (name) values (v_name) on conflict (user_id, name) do nothing;
    select id into v_tag_id from public.tags where name = v_name;
    insert into public.todo_tags (todo_id, tag_id) values (v_id, v_tag_id) on conflict do nothing;
  end loop;
  return v_id;
end;
$$;

create or replace function public.delete_todo(p_id bigint)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from public.todos where id = p_id;
  get diagnostics v_count = row_count;
  delete from public.tags g where not exists (select 1 from public.todo_tags tt where tt.tag_id = g.id);
  return v_count > 0;
end;
$$;

revoke execute on function public.add_todo(text, date, text[]) from public, anon;
revoke execute on function public.delete_todo(bigint)           from public, anon;
grant  execute on function public.add_todo(text, date, text[]) to authenticated;
grant  execute on function public.delete_todo(bigint)           to authenticated;
