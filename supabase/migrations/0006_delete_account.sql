-- Lets a signed-in person delete their own account. Run this once in the Supabase SQL Editor.
-- Trips they own that nobody else belongs to are deleted with them. If an owned trip still has other members,
-- the call fails with a readable message: the owner removes those members first (Share dialog), because ownership cannot be handed over yet.
-- Trips they only edit are left alone; their membership goes with the account.
create or replace function delete_my_account() returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if exists (
    select 1 from trip t join trip_member m on m.trip_id = t.id
    where t.owner_id = uid and m.user_id <> uid
  ) then
    raise exception 'You still share a trip you own. Remove the other people from it (Share), then try again.';
  end if;
  delete from trip_invite where invited_by = uid;
  delete from trip where owner_id = uid;
  delete from auth.users where id = uid;
end $$;
revoke all on function delete_my_account() from public, anon;
grant execute on function delete_my_account() to authenticated;
