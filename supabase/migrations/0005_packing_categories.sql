-- Packing categories. Run once in the Supabase SQL Editor, after 0001-0004.
-- Run this BEFORE using the new Packing tab with sync on: the app now syncs packing_category and packing_item.category_id.

alter table packing_item add column category_id uuid;

create table packing_category (
  id uuid primary key,
  trip_id uuid not null references trip(id) on delete cascade,
  name text not null,
  icon text not null,
  position integer not null default 0,
  updated_at bigint not null, deleted boolean not null default false, seq bigint not null default nextval('change_seq')
);
create index on packing_category (trip_id, seq);

create trigger packing_category_guard before insert or update on packing_category for each row execute function sync_guard();

alter table packing_category enable row level security;
create policy packing_category_rw on packing_category for all to authenticated using (is_member(trip_id)) with check (is_member(trip_id));
grant select, insert, update on packing_category to authenticated;

-- Newcomers get categories too when they join a trip.
create or replace function touch_trip_rows() returns trigger language plpgsql security definer set search_path = public as $$
declare t text;
begin
  perform set_config('waymark.touch', '1', true);
  foreach t in array array['trip','place','stop','plan_item','leg','idea','idea_vote','expense','packing_category','packing_item','booking'] loop
    execute format('update %I set updated_at = updated_at where %s = $1', t, case when t = 'trip' then 'id' else 'trip_id' end) using new.trip_id;
  end loop;
  perform set_config('waymark.touch', '', true);
  return new;
end $$;

alter publication supabase_realtime add table packing_category;
