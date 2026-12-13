-- Newer Supabase projects do not automatically let the API role touch new tables. Row-level security still decides what each person can see.
grant usage on schema public to authenticated;
grant select, insert, update on trip, place, stop, plan_item, leg, idea, idea_vote, expense, packing_item, booking to authenticated;
grant select on trip_member, trip_invite, profile to authenticated;
grant usage, select on sequence change_seq to authenticated;
