-- Squad HQ builder scenarios saved to the signed-in account (one row per user, all teams).
begin;
alter table public.saved_feature_data drop constraint if exists saved_feature_data_feature_check;
alter table public.saved_feature_data add constraint saved_feature_data_feature_check check (feature in ('scout','stats','arcade','squad'));
commit;
