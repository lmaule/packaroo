-- Packaroo cloud schema. Paste this whole file into the Supabase SQL Editor and run it once, then run 0002 and 0003.
-- Every trip table mirrors the local SQLite table, plus a server-assigned `seq` that clients use to pull changes.

create sequence if not exists change_seq;

create table profile (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique
);

create table trip (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references auth.users(id),
  title text not null,
  start_date text not null,
  home_currency text not null default 'USD',
  updated_at bigint not null,
  deleted boolean not null default false,
  seq bigint not null default nextval('change_seq')
);

create table trip_member (
  trip_id uuid not null references trip(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'editor' check (role in ('owner', 'editor')),
  primary key (trip_id, user_id)
);

create table trip_invite (
  trip_id uuid not null references trip(id) on delete cascade,
  email text not null,
  invited_by uuid not null default auth.uid() references auth.users(id),
  primary key (trip_id, email)
);

create table place (
  id uuid primary key,
  trip_id uuid not null references trip(id) on delete cascade,
  provider_id text, name text not null, lat double precision not null, lon double precision not null,
  category text, address text,
  updated_at bigint not null, deleted boolean not null default false, seq bigint not null default nextval('change_seq')
);
create table stop (
  id uuid primary key,
  trip_id uuid not null references trip(id) on delete cascade,
  place_id uuid not null references place(id),
  nights integer not null check (nights >= 0), position integer not null,
  updated_at bigint not null, deleted boolean not null default false, seq bigint not null default nextval('change_seq')
);
create table plan_item (
  id uuid primary key,
  trip_id uuid not null references trip(id) on delete cascade,
  date text not null, title text not null, start_time text, notes text not null default '', position integer not null,
  updated_at bigint not null, deleted boolean not null default false, seq bigint not null default nextval('change_seq')
);
-- No (from, to) uniqueness here: two people may add the same leg offline, and the app shows the newest.
create table leg (
  id uuid primary key,
  trip_id uuid not null references trip(id) on delete cascade,
  from_stop_id uuid not null references stop(id), to_stop_id uuid not null references stop(id),
  mode text not null, depart_time text, notes text not null default '',
  updated_at bigint not null, deleted boolean not null default false, seq bigint not null default nextval('change_seq')
);
create table idea (
  id uuid primary key,
  trip_id uuid not null references trip(id) on delete cascade,
  title text not null, notes text not null default '',
  updated_at bigint not null, deleted boolean not null default false, seq bigint not null default nextval('change_seq')
);
create table expense (
  id uuid primary key,
  trip_id uuid not null references trip(id) on delete cascade,
  description text not null, category text not null,
  amount_minor bigint not null check (amount_minor > 0), currency text not null,
  rate double precision not null check (rate > 0), home_minor bigint not null,
  updated_at bigint not null, deleted boolean not null default false, seq bigint not null default nextval('change_seq')
);
create table packing_item (
  id uuid primary key,
  trip_id uuid not null references trip(id) on delete cascade,
  label text not null, checked boolean not null default false,
  updated_at bigint not null, deleted boolean not null default false, seq bigint not null default nextval('change_seq')
);
create table booking (
  id uuid primary key,
  trip_id uuid not null references trip(id) on delete cascade,
  kind text not null, title text not null, date text, confirmation text not null default '',
  updated_at bigint not null, deleted boolean not null default false, seq bigint not null default nextval('change_seq')
);

create index on trip_member (user_id);
create index on place (trip_id, seq);
create index on stop (trip_id, seq);
create index on plan_item (trip_id, seq);
create index on leg (trip_id, seq);
create index on idea (trip_id, seq);
create index on expense (trip_id, seq);
create index on packing_item (trip_id, seq);
create index on booking (trip_id, seq);
create index on trip (seq);

-- Last write wins: a push older than what the server already holds is ignored.
-- Otherwise the row gets a fresh seq so every client pulls it. The trip id, owner and creator can never be changed.
create function sync_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    if coalesce(current_setting('waymark.touch', true), '') <> '1' then
      if new.updated_at < old.updated_at then return null; end if;
      -- An identical re-push (for example an echo of a pulled row) changes nothing, so nobody is woken up for it.
      if (to_jsonb(new) - 'seq') = (to_jsonb(old) - 'seq') then return null; end if;
    end if;
    new.id := old.id;
    if tg_table_name = 'trip' then new.owner_id := old.owner_id; else new.trip_id := old.trip_id; end if;
  end if;
  new.seq := nextval('change_seq');
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['trip','place','stop','plan_item','leg','idea','expense','packing_item','booking'] loop
    execute format('create trigger %I_guard before insert or update on %I for each row execute function sync_guard()', t, t);
  end loop;
end $$;

-- Membership helper. security definer so policies on trip_member do not recurse into themselves.
create function is_member(tid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from trip_member where trip_id = tid and user_id = auth.uid())
$$;
create function is_owner(tid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from trip_member where trip_id = tid and user_id = auth.uid() and role = 'owner')
$$;

-- The creator of a trip becomes its owner member.
create function add_owner_member() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into trip_member (trip_id, user_id, role) values (new.id, new.owner_id, 'owner') on conflict do nothing;
  return new;
end $$;
create trigger trip_owner_member after insert on trip for each row execute function add_owner_member();

-- When someone joins a trip, give every row of it a new seq so the newcomer's next pull picks up the whole trip,
-- even though their pull cursor is already past the old numbers.
create function touch_trip_rows() returns trigger language plpgsql security definer set search_path = public as $$
declare t text;
begin
  perform set_config('waymark.touch', '1', true);
  foreach t in array array['trip','place','stop','plan_item','leg','idea','expense','packing_item','booking'] loop
    execute format('update %I set updated_at = updated_at where %s = $1', t, case when t = 'trip' then 'id' else 'trip_id' end) using new.trip_id;
  end loop;
  perform set_config('waymark.touch', '', true);
  return new;
end $$;
create trigger member_joined after insert on trip_member for each row execute function touch_trip_rows();

-- Every sign-up gets a profile row, which is how invites find people by email. Existing invites are claimed on first sign-in.
create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profile (user_id, email) values (new.id, lower(new.email)) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();
-- Accounts created before this script ran still need a profile.
insert into profile (user_id, email) select id, lower(email) from auth.users where email is not null on conflict do nothing;

alter table profile enable row level security;
alter table trip enable row level security;
alter table trip_member enable row level security;
alter table trip_invite enable row level security;
alter table place enable row level security;
alter table stop enable row level security;
alter table plan_item enable row level security;
alter table leg enable row level security;
alter table idea enable row level security;
alter table expense enable row level security;
alter table packing_item enable row level security;
alter table booking enable row level security;

create policy profile_read on profile for select to authenticated
  using (user_id = auth.uid() or exists (
    select 1 from trip_member a join trip_member b on a.trip_id = b.trip_id
    where a.user_id = auth.uid() and b.user_id = profile.user_id));

-- A trip row can be inserted by its creator, and read or changed by members. Soft delete is an update; nothing is hard-deleted by clients.
create policy trip_insert on trip for insert to authenticated with check (owner_id = auth.uid());
create policy trip_select on trip for select to authenticated using (is_member(id) or owner_id = auth.uid());
create policy trip_update on trip for update to authenticated using (is_member(id)) with check (is_member(id));

create policy member_read on trip_member for select to authenticated using (is_member(trip_id));
create policy invite_read on trip_invite for select to authenticated using (is_member(trip_id));

do $$
declare t text;
begin
  foreach t in array array['place','stop','plan_item','leg','idea','expense','packing_item','booking'] loop
    execute format('create policy %I_rw on %I for all to authenticated using (is_member(trip_id)) with check (is_member(trip_id))', t, t);
  end loop;
end $$;

-- Invites. The owner invites by email; if that person already has an account they join at once,
-- otherwise the invite waits and claim_invites() (called by the app after sign-in) adds them.
create function invite_member(p_trip uuid, p_email text) returns text language plpgsql security definer set search_path = public as $$
declare e text := lower(trim(p_email)); uid uuid;
begin
  if not is_owner(p_trip) then raise exception 'Only the trip owner can invite people.'; end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'That does not look like an email address.'; end if;
  select user_id into uid from profile where email = e;
  if uid is not null then
    insert into trip_member (trip_id, user_id, role) values (p_trip, uid, 'editor') on conflict do nothing;
    return 'joined';
  end if;
  insert into trip_invite (trip_id, email, invited_by) values (p_trip, e, auth.uid()) on conflict do nothing;
  return 'pending';
end $$;

create function claim_invites() returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  with mine as (select lower(email) as email from auth.users where id = auth.uid()),
  added as (
    insert into trip_member (trip_id, user_id, role)
    select i.trip_id, auth.uid(), 'editor' from trip_invite i join mine m on m.email = i.email
    on conflict do nothing returning 1)
  select count(*) into n from added;
  delete from trip_invite where email = (select lower(email) from auth.users where id = auth.uid());
  return n;
end $$;

create function remove_member(p_trip uuid, p_user uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not (is_owner(p_trip) or p_user = auth.uid()) then raise exception 'Not allowed.'; end if;
  delete from trip_member where trip_id = p_trip and user_id = p_user and role <> 'owner';
end $$;

revoke all on function invite_member, claim_invites, remove_member from public;
grant execute on function invite_member, claim_invites, remove_member to authenticated;

-- Live updates: clients listen for changes and then pull. Row-level security applies to what each client is told.
alter publication supabase_realtime add table trip, trip_member, place, stop, plan_item, leg, idea, expense, packing_item, booking;
