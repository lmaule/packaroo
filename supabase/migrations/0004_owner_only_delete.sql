-- Only a trip's owner can delete it for everyone. Run this once in the Supabase SQL Editor.
-- When an editor deletes a trip, the delete stays on their own computer: the cloud copy keeps `deleted = false`.
-- This trigger sorts before trip_guard, so the guard still stamps the new seq afterwards.
create or replace function trip_owner_only_delete() returns trigger language plpgsql as $$
begin
  if new.deleted and not old.deleted and old.owner_id is distinct from auth.uid() then
    new.deleted := old.deleted;
  end if;
  return new;
end $$;

drop trigger if exists trip_delete_guard on trip;
create trigger trip_delete_guard before update on trip for each row execute function trip_owner_only_delete();
