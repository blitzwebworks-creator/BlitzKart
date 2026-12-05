-- Keep an auditable record that a new customer explicitly agreed to the
-- account privacy notice and terms during registration.
create table if not exists public.account_privacy_consents (
  user_id uuid primary key references auth.users(id) on delete cascade,
  purpose text not null check (purpose = 'account_registration'),
  privacy_notice_version text not null,
  terms_version text not null,
  consented_at timestamptz not null default now()
);

alter table public.account_privacy_consents enable row level security;
revoke all on public.account_privacy_consents from public, anon, authenticated;
grant select on public.account_privacy_consents to service_role;

comment on table public.account_privacy_consents is
  'Server-recorded account-registration consent evidence. Customers cannot read or alter this audit record directly.';

-- New accounts now use email/password and do not need a phone number to sign
-- up. Delivery contact numbers are collected on saved delivery addresses.
-- The auth row, profile, and consent record are written in one transaction;
-- missing or mismatched consent metadata aborts account creation.
create or replace function public.create_profile_for_auth_user() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_full_name text := btrim(coalesce(new.raw_user_meta_data->>'full_name', ''));
  v_phone text := nullif(btrim(coalesce(new.raw_user_meta_data->>'phone', '')), '');
begin
  if length(v_full_name) not between 2 and 100 then
    raise exception 'Enter a name between 2 and 100 characters';
  end if;
  if v_phone is not null and v_phone !~ '^\+91[6-9][0-9]{9}$' then
    raise exception 'A valid Indian mobile number is required';
  end if;
  if new.raw_user_meta_data->>'privacy_consent' is distinct from 'true'
    or new.raw_user_meta_data->>'privacy_notice_version' is distinct from 'auth-registration-v1'
    or new.raw_user_meta_data->>'terms_accepted' is distinct from 'true'
    or new.raw_user_meta_data->>'terms_version' is distinct from 'terms-v1' then
    raise exception 'Privacy and terms consent is required';
  end if;

  insert into public.profiles(id, full_name, email, phone)
  values (new.id, v_full_name, coalesce(new.email, ''), v_phone);

  insert into public.account_privacy_consents(user_id, purpose, privacy_notice_version, terms_version, consented_at)
  values (new.id, 'account_registration', 'auth-registration-v1', 'terms-v1', now());

  return new;
end;
$$;

