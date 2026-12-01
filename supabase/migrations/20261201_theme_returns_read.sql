-- Theme Returns (theme_returns / theme_returns_members) をダッシュボード (anon) から読めるようにする。
--
-- 配信は jquants-scanner の scripts/daily/theme_returns.py。ダッシュボードは anon キーで直接読むので、
-- RLS が有効なのに SELECT のポリシーが無いと、エラーにならず 0 行で返る (画面は「No data」)。
--
-- このファイルは anon に SELECT だけを足す。RLS の有効・無効と書き込みのポリシーには触らない
-- (RLS が無効なら anon は元から読めるので、ポリシーは置くだけで効かない。ここで RLS を有効にすると、
--  配信側が anon キーで書いている場合に毎晩の書き込みが止まるので、あえて有効にしない)。
-- 何度実行しても同じ結果になる。Supabase の SQL Editor で実行する。
--
-- 実行前の確認 (任意): 今のポリシー
--   select tablename, policyname, roles, cmd from pg_policies
--   where schemaname = 'public' and tablename in ('theme_returns', 'theme_returns_members');

do $$
declare
  t text;
begin
  foreach t in array array['theme_returns', 'theme_returns_members'] loop
    if to_regclass('public.' || t) is null then
      raise notice 'skip: public.% does not exist', t;
      continue;
    end if;

    execute format('drop policy if exists "anon_read" on public.%I', t);
    execute format('create policy "anon_read" on public.%I for select to anon, authenticated using (true)', t);
    execute format('grant select on public.%I to anon, authenticated', t);
  end loop;
end $$;
