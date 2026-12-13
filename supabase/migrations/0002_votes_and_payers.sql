-- Unused: voting and who-owes-who were removed from the app. Kept so existing projects and new ones stay identical; safe to run or skip.
-- Idea voting and who-paid. Run once in the SQL Editor, after 0001.

alter table expense add column paid_by text;

create table idea_vote (
  id uuid primary key,
  trip_id uuid not null references trip(id) on delete cascade,
  idea_id uuid not null references idea(id),
  user_id uuid not null,
  updated_at bigint not null,
  deleted boolean not null default false,
  seq bigint not null default nextval('change_seq')
);
create index on idea_vote (trip_id, seq);

create trigger idea_vote_guard before insert or update on idea_vote for each row execute function sync_guard();

alter table idea_vote enable row level security;
-- Anyone on the trip can see votes, but you can only cast or withdraw your own.
create policy idea_vote_read on idea_vote for select to authenticated using (is_member(trip_id));
create policy idea_vote_write on idea_vote for insert to authenticated with check (is_member(trip_id) and user_id = auth.uid());
create policy idea_vote_update on idea_vote for update to authenticated using (is_member(trip_id) and user_id = auth.uid()) with check (is_member(trip_id) and user_id = auth.uid());

-- Newcomers get votes too when they join a trip.
create or replace function touch_trip_rows() returns trigger language plpgsql security definer set search_path = public as $$
declare t text;
begin
  perform set_config('waymark.touch', '1', true);
  foreach t in array array['trip','place','stop','plan_item','leg','idea','idea_vote','expense','packing_item','booking'] loop
    execute format('update %I set updated_at = updated_at where %s = $1', t, case when t = 'trip' then 'id' else 'trip_id' end) using new.trip_id;
  end loop;
  perform set_config('waymark.touch', '', true);
  return new;
end $$;

alter publication supabase_realtime add table idea_vote;
