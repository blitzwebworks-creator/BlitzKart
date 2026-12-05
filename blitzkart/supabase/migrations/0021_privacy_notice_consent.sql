-- Record active consent for customer-submitted contact and order requests.
-- Existing requests remain NULL: this migration does not infer past consent.
alter table public.support_requests
  add column if not exists privacy_consent_at timestamptz,
  add column if not exists privacy_notice_version text,
  add column if not exists privacy_consent_purpose text;

alter table public.customer_requests
  add column if not exists privacy_consent_at timestamptz,
  add column if not exists privacy_notice_version text,
  add column if not exists privacy_consent_purpose text;

-- Keep the public form's existing atomic rate limit and add consent + optional
-- account-order linkage in the same transaction.
create or replace function public.submit_support_request_with_consent(
  p_rate_key text,
  p_customer_id uuid,
  p_order_id uuid,
  p_contact_name text,
  p_contact_email text,
  p_contact_phone text,
  p_subject text,
  p_message text,
  p_privacy_notice_version text,
  p_privacy_consent_purpose text
) returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_request_id uuid;
begin
  if p_privacy_notice_version is distinct from 'privacy-notice-v1'
    or p_privacy_consent_purpose is null
    or p_privacy_consent_purpose not in ('public_contact','account_support','privacy_request') then
    raise exception 'Privacy consent is required';
  end if;
  if p_order_id is not null and (
    p_customer_id is null or not exists (
      select 1 from public.orders o where o.id = p_order_id and o.customer_id = p_customer_id
    )
  ) then
    raise exception 'Order is not available for this account';
  end if;

  v_request_id := public.submit_public_support_request(
    p_rate_key, p_customer_id, p_contact_name, p_contact_email,
    p_contact_phone, p_subject, p_message
  );
  if v_request_id is null then return null; end if;

  update public.support_requests
     set order_id = p_order_id,
         privacy_consent_at = now(),
         privacy_notice_version = p_privacy_notice_version,
         privacy_consent_purpose = p_privacy_consent_purpose
   where id = v_request_id;
  return v_request_id;
end;
$$;

revoke all on function public.submit_support_request_with_consent(text,uuid,uuid,text,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.submit_support_request_with_consent(text,uuid,uuid,text,text,text,text,text,text,text) to service_role;

-- Keep the existing account/order eligibility checks and image validation,
-- then record the consent evidence as part of the same database transaction.
create function public.create_customer_request_with_consent(
  p_request_type text,
  p_order_id uuid,
  p_reason text,
  p_details text,
  p_request_images text[],
  p_privacy_notice_version text,
  p_privacy_consent_purpose text
) returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_request_id uuid;
  v_expected_purpose text;
begin
  v_expected_purpose := case when p_request_type = 'account_deletion' then 'account_deletion' else 'order_request' end;
  if p_privacy_notice_version is distinct from 'privacy-notice-v1'
    or p_privacy_consent_purpose is distinct from v_expected_purpose then
    raise exception 'Privacy consent is required';
  end if;

  v_request_id := public.create_customer_request(
    p_request_type, p_order_id, p_reason, p_details, coalesce(p_request_images, '{}')
  );
  update public.customer_requests
     set privacy_consent_at = now(),
         privacy_notice_version = p_privacy_notice_version,
         privacy_consent_purpose = p_privacy_consent_purpose
   where id = v_request_id and customer_id = auth.uid();
  if not found then raise exception 'Request could not be recorded'; end if;
  return v_request_id;
end;
$$;

-- Require the consent-aware entry point for all authenticated customer forms.
revoke all on function public.create_customer_request(text,uuid,text,text,text[]) from public, anon, authenticated;
revoke all on function public.create_customer_request_with_consent(text,uuid,text,text,text[],text,text) from public, anon;
grant execute on function public.create_customer_request_with_consent(text,uuid,text,text,text[],text,text) to authenticated;
