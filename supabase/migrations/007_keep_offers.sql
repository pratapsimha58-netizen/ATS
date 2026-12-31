-- A candidate with an offer cannot be deleted, so the offer record cannot vanish with them.
begin;
alter table public.offers drop constraint offers_application_id_fkey;
alter table public.offers add constraint offers_application_id_fkey
  foreign key (application_id) references public.applications(id) on delete restrict;
commit;
