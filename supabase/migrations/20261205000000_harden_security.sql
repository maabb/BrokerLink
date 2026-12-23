/*
# Security hardening

- Blocks self-assignment of the 'admin' role through the Data API.
- Stops clients from writing ratings/deal counters and from forging proposals
  or reviews against other users' records.
- Keeps profile email addresses out of public reads (an admin-only RPC exposes
  them to the admin portal).
- Revokes leaked default admin credentials from earlier deployments and removes
  public EXECUTE on privileged functions.
*/

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Profiles: clients may only create/update themselves as customer/provider.
--    The admin role is assigned out-of-band by `npm run setup:admin`.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = id AND role IN ('customer', 'provider'));

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id AND role IN ('customer', 'provider'));

-- Emails are sensitive: expose only the columns the marketplace actually needs.
REVOKE SELECT ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, full_name, role, created_at) ON public.profiles TO anon, authenticated;

-- Admin-only view of profiles (including emails), used by the admin portal.
CREATE OR REPLACE FUNCTION public.admin_get_profiles() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  is_admin boolean;
BEGIN
  SELECT (role = 'admin') INTO is_admin FROM public.profiles WHERE id = auth.uid();
  IF COALESCE(is_admin, false) = false THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  RETURN COALESCE(
    (SELECT jsonb_agg(to_jsonb(p) ORDER BY p.created_at DESC) FROM public.profiles p),
    '[]'::jsonb
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_get_profiles() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_profiles() TO authenticated;

-- ---------------------------------------------------------------------------
-- 2. Proposals: a provider may only propose with their own company, on an open
--    request. Prevents writing proposals for someone else's company.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "proposals_insert_own" ON public.proposals;
CREATE POLICY "proposals_insert_own" ON public.proposals FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = provider_id
  AND EXISTS (
    SELECT 1 FROM public.companies c
    WHERE c.id = company_id AND c.owner_id = auth.uid()
  )
  AND EXISTS (
    SELECT 1 FROM public.service_requests sr
    WHERE sr.id = request_id AND sr.status = 'open'
  )
);

DROP POLICY IF EXISTS "proposals_update_own" ON public.proposals;
CREATE POLICY "proposals_update_own" ON public.proposals FOR UPDATE
TO authenticated
USING (auth.uid() = provider_id)
WITH CHECK (
  auth.uid() = provider_id
  AND EXISTS (
    SELECT 1 FROM public.companies c
    WHERE c.id = company_id AND c.owner_id = auth.uid()
  )
);

-- An accepted proposal backs a deal; deleting it would cascade-delete the deal
-- without rolling back the company's deal count.
DROP POLICY IF EXISTS "proposals_delete_own" ON public.proposals;
CREATE POLICY "proposals_delete_own" ON public.proposals FOR DELETE
TO authenticated
USING (auth.uid() = provider_id AND status <> 'accepted');

-- ---------------------------------------------------------------------------
-- 3. Reviews: only the customer who completed the deal may review it.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "reviews_insert_own" ON public.reviews;
CREATE POLICY "reviews_insert_own" ON public.reviews FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = customer_id
  AND EXISTS (
    SELECT 1 FROM public.deals d
    WHERE d.id = deal_id
      AND d.customer_id = auth.uid()
      AND d.company_id = reviews.company_id
  )
);

DROP POLICY IF EXISTS "reviews_update_own" ON public.reviews;
CREATE POLICY "reviews_update_own" ON public.reviews FOR UPDATE
TO authenticated
USING (auth.uid() = customer_id)
WITH CHECK (
  auth.uid() = customer_id
  AND EXISTS (
    SELECT 1 FROM public.deals d
    WHERE d.id = deal_id
      AND d.customer_id = auth.uid()
      AND d.company_id = reviews.company_id
  )
);

-- Requests and companies with completed deals must not be deleted: foreign
-- keys cascade to deals/reviews while the company counters stay incremented.
DROP POLICY IF EXISTS "requests_delete_own" ON public.service_requests;
CREATE POLICY "requests_delete_own" ON public.service_requests FOR DELETE
TO authenticated
USING (
  auth.uid() = customer_id
  AND NOT EXISTS (SELECT 1 FROM public.deals d WHERE d.request_id = public.service_requests.id)
);

DROP POLICY IF EXISTS "companies_delete_own" ON public.companies;
CREATE POLICY "companies_delete_own" ON public.companies FOR DELETE
TO authenticated
USING (
  auth.uid() = owner_id
  AND NOT EXISTS (SELECT 1 FROM public.deals d WHERE d.company_id = public.companies.id)
);

-- ---------------------------------------------------------------------------
-- 4. Company stats are maintained by trusted database code only.
--    (SECURITY DEFINER functions run as postgres and are allowed through.)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_company_stats() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user IN ('postgres', 'service_role') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.deal_count := 0;
    NEW.avg_rating := 0;
    NEW.review_count := 0;
  ELSE
    NEW.deal_count := OLD.deal_count;
    NEW.avg_rating := OLD.avg_rating;
    NEW.review_count := OLD.review_count;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_company_stats ON public.companies;
CREATE TRIGGER trg_protect_company_stats
BEFORE INSERT OR UPDATE ON public.companies
FOR EACH ROW EXECUTE FUNCTION public.protect_company_stats();

REVOKE EXECUTE ON FUNCTION public.protect_company_stats() FROM PUBLIC, anon, authenticated;

-- Internal trigger function must not be callable through the Data API.
REVOKE EXECUTE ON FUNCTION public.refresh_company_rating() FROM PUBLIC, anon, authenticated;

-- Only signed-in users may accept proposals (anons never had a JWT to satisfy
-- the ownership check, but PUBLIC EXECUTE still exposed the endpoint).
REVOKE EXECUTE ON FUNCTION public.accept_proposal(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_proposal(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. Invalidate the demo admin password that was published in git history.
--    The account must now be set up via `npm run setup:admin` with secrets from
--    the gitignored .env.local file.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  crypto_schema text;
BEGIN
  SELECT n.nspname INTO STRICT crypto_schema
  FROM pg_catalog.pg_extension e
  JOIN pg_catalog.pg_namespace n ON n.oid = e.extnamespace
  WHERE e.extname = 'pgcrypto';

  EXECUTE format(
    'UPDATE auth.users SET encrypted_password = %1$I.crypt(gen_random_uuid()::text, %1$I.gen_salt(''bf'')),
     updated_at = now() WHERE id = $1', crypto_schema
  ) USING '11111111-1111-4111-8111-111111111111'::uuid;
END;
$$;

DELETE FROM auth.refresh_tokens WHERE user_id = '11111111-1111-4111-8111-111111111111';
DELETE FROM auth.sessions WHERE user_id = '11111111-1111-4111-8111-111111111111';
