-- DANGER: deletes every Packaroo table and function in this Supabase project's public schema, and all trip data in them.
-- Use only to start over when 0001_init.sql was applied halfway. Then run 0001 and 0002 again.
drop table if exists idea_vote, booking, packing_item, packing_category, expense, idea, leg, plan_item, stop, place, trip_invite, trip_member, trip, profile cascade;
drop function if exists sync_guard, is_member, is_owner, add_owner_member, handle_new_user, touch_trip_rows, invite_member, claim_invites, remove_member cascade;
drop sequence if exists change_seq cascade;
