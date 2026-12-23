-- User roles and email addresses come from registration and Supabase Auth.
REVOKE INSERT, UPDATE ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT INSERT (id, full_name, role), UPDATE (full_name) ON public.profiles TO authenticated;

DROP POLICY IF EXISTS profiles_public_read ON public.profiles;
REVOKE SELECT (id, full_name, role, created_at) ON public.profiles FROM anon;
CREATE POLICY profiles_read_own ON public.profiles FOR SELECT
TO authenticated USING (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE
TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE FUNCTION public.create_signup_profile() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  signup_role text := NEW.raw_user_meta_data ->> 'role';
  signup_name text := btrim(NEW.raw_user_meta_data ->> 'full_name');
BEGIN
  IF signup_role IN ('customer', 'provider') AND signup_name <> '' THEN
    INSERT INTO public.profiles (id, full_name, role)
    VALUES (NEW.id, signup_name, signup_role)
    ON CONFLICT (id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_signup_profile() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER brokerlink_create_signup_profile
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.create_signup_profile();

CREATE FUNCTION public.has_admin_session() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    JOIN auth.sessions s ON s.user_id = p.id
    WHERE p.id = auth.uid() AND p.role = 'admin'
      AND s.id::text = auth.jwt() ->> 'session_id'
  );
$$;

REVOKE EXECUTE ON FUNCTION public.has_admin_session() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_admin_session() TO authenticated;

-- Also revoke sessions when the previous migration was applied before session
-- revocation was included. The account can sign in again with its rotated password.
DELETE FROM auth.refresh_tokens WHERE user_id = '11111111-1111-4111-8111-111111111111';
DELETE FROM auth.sessions WHERE user_id = '11111111-1111-4111-8111-111111111111';

CREATE OR REPLACE FUNCTION public.admin_get_profiles() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.has_admin_session() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;

  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', p.id, 'email', u.email, 'full_name', p.full_name,
      'role', p.role, 'created_at', p.created_at
    ) ORDER BY p.created_at DESC), '[]'::jsonb)
    FROM public.profiles p JOIN auth.users u ON u.id = p.id
  );
END;
$$;

-- Open requests are visible to providers. Messages, prices and deals are private
-- to the participants and administrators.
DROP POLICY IF EXISTS requests_public_read ON public.service_requests;
CREATE POLICY requests_marketplace_read ON public.service_requests FOR SELECT
TO authenticated USING (
  customer_id = (SELECT auth.uid())
  OR (SELECT public.has_admin_session())
  OR (status = 'open' AND EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'provider'
  ))
);

DROP POLICY IF EXISTS proposals_public_read ON public.proposals;
CREATE POLICY proposals_participants_read ON public.proposals FOR SELECT
TO authenticated USING (
  provider_id = (SELECT auth.uid())
  OR (SELECT public.has_admin_session())
  OR EXISTS (
    SELECT 1 FROM public.service_requests r
    WHERE r.id = proposals.request_id AND r.customer_id = (SELECT auth.uid())
  )
);

DROP POLICY IF EXISTS deals_public_read ON public.deals;
CREATE POLICY deals_participants_read ON public.deals FOR SELECT
TO authenticated USING (
  customer_id = (SELECT auth.uid())
  OR (SELECT public.has_admin_session())
  OR EXISTS (
    SELECT 1 FROM public.companies c
    WHERE c.id = deals.company_id AND c.owner_id = (SELECT auth.uid())
  )
);

DROP POLICY IF EXISTS deals_insert_customer ON public.deals;
REVOKE INSERT, UPDATE, DELETE ON public.deals FROM PUBLIC, anon, authenticated;

-- Clients can edit text and prices, while workflow state changes only in the RPC.
REVOKE INSERT, UPDATE ON public.proposals FROM PUBLIC, anon, authenticated;
GRANT INSERT (request_id, company_id, provider_id, price, message),
  UPDATE (price, message) ON public.proposals TO authenticated;

DROP POLICY IF EXISTS proposals_update_own ON public.proposals;
CREATE POLICY proposals_update_own ON public.proposals FOR UPDATE TO authenticated
USING (provider_id = auth.uid() AND status = 'pending' AND EXISTS (
  SELECT 1 FROM public.service_requests r WHERE r.id = proposals.request_id AND r.status = 'open'
))
WITH CHECK (provider_id = auth.uid() AND status = 'pending');

REVOKE INSERT, UPDATE ON public.service_requests FROM PUBLIC, anon, authenticated;
GRANT INSERT (customer_id, title, description, category_id, budget),
  UPDATE (title, description, category_id, budget) ON public.service_requests TO authenticated;

DROP POLICY IF EXISTS requests_insert_own ON public.service_requests;
CREATE POLICY requests_insert_own ON public.service_requests FOR INSERT
TO authenticated WITH CHECK (customer_id = auth.uid() AND EXISTS (
  SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'customer'
));

DROP POLICY IF EXISTS companies_insert_own ON public.companies;
CREATE POLICY companies_insert_own ON public.companies FOR INSERT
TO authenticated WITH CHECK (owner_id = auth.uid() AND EXISTS (
  SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'provider'
));

REVOKE UPDATE ON public.companies FROM PUBLIC, anon, authenticated;
GRANT UPDATE (name, description, category_id, city, country, website, logo_url,
  num_partners, employees_count, products_services) ON public.companies TO authenticated;

REVOKE INSERT, UPDATE ON public.reviews FROM PUBLIC, anon, authenticated;
GRANT INSERT (deal_id, company_id, customer_id, rating, comment) ON public.reviews TO authenticated;
GRANT UPDATE (rating, comment) ON public.reviews TO authenticated;

-- Display public reviews without exposing the underlying deal or customer IDs.
DROP POLICY IF EXISTS reviews_public_read ON public.reviews;
CREATE POLICY reviews_private_read ON public.reviews FOR SELECT TO authenticated
USING (customer_id = (SELECT auth.uid()) OR (SELECT public.has_admin_session()));
REVOKE SELECT ON public.reviews FROM PUBLIC, anon;

CREATE VIEW public.company_reviews AS
SELECT r.id, r.company_id, r.rating, r.comment, r.created_at, p.full_name AS reviewer_name
FROM public.reviews r LEFT JOIN public.profiles p ON p.id = r.customer_id;
REVOKE ALL ON public.company_reviews FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.company_reviews TO anon, authenticated;

DROP POLICY IF EXISTS reviews_insert_own ON public.reviews;
CREATE POLICY reviews_insert_own ON public.reviews FOR INSERT TO authenticated
WITH CHECK (customer_id = auth.uid() AND EXISTS (
  SELECT 1 FROM public.deals d WHERE d.id = reviews.deal_id
    AND d.customer_id = auth.uid() AND d.company_id = reviews.company_id
));

DROP POLICY IF EXISTS reviews_update_own ON public.reviews;
CREATE POLICY reviews_update_own ON public.reviews FOR UPDATE TO authenticated
USING (customer_id = auth.uid())
WITH CHECK (customer_id = auth.uid() AND EXISTS (
  SELECT 1 FROM public.deals d WHERE d.id = reviews.deal_id
    AND d.customer_id = auth.uid() AND d.company_id = reviews.company_id
));

-- Protect deal history at the foreign keys, including under concurrent deletes.
ALTER TABLE public.deals
  DROP CONSTRAINT deals_request_id_fkey,
  DROP CONSTRAINT deals_proposal_id_fkey,
  DROP CONSTRAINT deals_company_id_fkey,
  ADD FOREIGN KEY (request_id) REFERENCES public.service_requests(id),
  ADD FOREIGN KEY (proposal_id) REFERENCES public.proposals(id),
  ADD FOREIGN KEY (company_id) REFERENCES public.companies(id);
CREATE INDEX IF NOT EXISTS idx_deals_request ON public.deals(request_id);

-- Both proposal creation and acceptance serialize on the request row.
CREATE FUNCTION public.require_open_proposal_request() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM 1 FROM public.service_requests r
  WHERE r.id = NEW.request_id AND r.status = 'open' FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This request is no longer open';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.require_open_proposal_request() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER brokerlink_require_open_proposal_request
BEFORE INSERT ON public.proposals
FOR EACH ROW EXECUTE FUNCTION public.require_open_proposal_request();

CREATE OR REPLACE FUNCTION public.accept_proposal(p_proposal_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  request_row public.service_requests%ROWTYPE;
  proposal_row public.proposals%ROWTYPE;
  deal_id uuid;
BEGIN
  SELECT r.* INTO request_row
  FROM public.service_requests r JOIN public.proposals p ON p.request_id = r.id
  WHERE p.id = p_proposal_id AND r.customer_id = auth.uid()
  FOR NO KEY UPDATE OF r;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Proposal not found for your requests' USING ERRCODE = '42501';
  END IF;

  SELECT d.id INTO deal_id FROM public.deals d
  WHERE d.request_id = request_row.id AND d.proposal_id = p_proposal_id;
  IF FOUND THEN
    RETURN deal_id;
  END IF;

  IF request_row.status <> 'open' OR EXISTS (
    SELECT 1 FROM public.deals d WHERE d.request_id = request_row.id
  ) THEN
    RAISE EXCEPTION 'This request is no longer open';
  END IF;

  SELECT p.* INTO proposal_row FROM public.proposals p
  JOIN public.companies c ON c.id = p.company_id AND c.owner_id = p.provider_id
  WHERE p.id = p_proposal_id AND p.status = 'pending' FOR UPDATE OF p;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This proposal is no longer available';
  END IF;

  INSERT INTO public.deals (request_id, proposal_id, company_id, customer_id)
  VALUES (request_row.id, proposal_row.id, proposal_row.company_id, request_row.customer_id)
  RETURNING id INTO deal_id;

  UPDATE public.proposals SET status = 'accepted' WHERE id = proposal_row.id;
  UPDATE public.proposals SET status = 'rejected'
  WHERE request_id = request_row.id AND id <> proposal_row.id AND status = 'pending';
  UPDATE public.service_requests SET status = 'closed' WHERE id = request_row.id;
  RETURN deal_id;
END;
$$;

CREATE FUNCTION public.refresh_company_deal_count() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE public.companies SET deal_count = deal_count - 1 WHERE id = OLD.company_id;
  ELSE
    UPDATE public.companies SET deal_count = deal_count + 1 WHERE id = NEW.company_id;
  END IF;
  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.refresh_company_deal_count() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER brokerlink_refresh_company_deal_count
AFTER INSERT OR DELETE ON public.deals
FOR EACH ROW EXECUTE FUNCTION public.refresh_company_deal_count();

CREATE OR REPLACE FUNCTION public.refresh_company_rating() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  company uuid := COALESCE(NEW.company_id, OLD.company_id);
BEGIN
  PERFORM 1 FROM public.companies c WHERE c.id = company FOR NO KEY UPDATE;
  UPDATE public.companies c SET
    avg_rating = stats.average, review_count = stats.total
  FROM (
    SELECT COALESCE(round(avg(r.rating), 2), 0) AS average, count(*) AS total
    FROM public.reviews r WHERE r.company_id = company
  ) stats
  WHERE c.id = company;
  RETURN NULL;
END;
$$;

UPDATE public.companies c SET
  deal_count = (SELECT count(*) FROM public.deals d WHERE d.company_id = c.id),
  avg_rating = COALESCE((SELECT round(avg(r.rating), 2) FROM public.reviews r WHERE r.company_id = c.id), 0),
  review_count = (SELECT count(*) FROM public.reviews r WHERE r.company_id = c.id);
