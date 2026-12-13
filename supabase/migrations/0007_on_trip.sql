-- Phase 4 (on the trip): ticking off plans and the journal. Run once in the Supabase SQL Editor, after 0001-0006.
-- Run it BEFORE using the new Today and Journal tabs with sync on. Journal photos are not synced; they stay on the computer that added them.

alter table plan_item add column done boolean not null default false;

create table journal_entry (
  id uuid primary key,
  trip_id uuid not null references trip(id) on delete cascade,
  date text not null,
  body text not null,
  updated_at bigint not null, deleted boolean not null default false, seq bigint not null default nextval('change_seq')
);
create index on journal_entry (trip_id, seq);

create trigger journal_entry_guard before insert or update on journal_entry for each row execute function sync_guard();

alter table journal_entry enable row level security;
create policy journal_entry_rw on journal_entry for all to authenticated using (is_member(trip_id)) with check (is_member(trip_id));
grant select, insert, update on journal_entry to authenticated;

-- Newcomers get journal entries too when they join a trip.
create or replace function touch_trip_rows() returns trigger language plpgsql security definer set search_path = public as $$
declare t text;
begin
  perform set_config('waymark.touch', '1', true);
  foreach t in array array['trip','place','stop','plan_item','leg','idea','idea_vote','expense','packing_category','packing_item','booking','journal_entry'] loop
    execute format('update %I set updated_at = updated_at where %s = $1', t, case when t = 'trip' then 'id' else 'trip_id' end) using new.trip_id;
  end loop;
  perform set_config('waymark.touch', '', true);
  return new;
end $$;

alter publication supabase_realtime add table journal_entry;
