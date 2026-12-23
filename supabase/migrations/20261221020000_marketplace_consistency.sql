-- Keep the one-argument RPC for existing callers. New clients send the
-- offer they actually displayed. The existing RPC locks request then proposal,
-- including for competing accepts. Raising here rolls back that same transaction.
CREATE FUNCTION public.accept_proposal(
  p_proposal_id uuid, p_expected_price numeric, p_expected_message text
) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  accepted_deal uuid;
BEGIN
  accepted_deal := public.accept_proposal(p_proposal_id);
  IF NOT EXISTS (
    SELECT 1 FROM public.proposals p
    WHERE p.id = p_proposal_id
      AND p.price IS NOT DISTINCT FROM p_expected_price
      AND p.message IS NOT DISTINCT FROM p_expected_message
  ) THEN
    RAISE EXCEPTION 'This proposal changed. Review the updated price and message before accepting.';
  END IF;
  RETURN accepted_deal;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.accept_proposal(uuid, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_proposal(uuid, numeric, text) TO authenticated;

-- Compare the original values of edited fields under a row lock. A retry
-- after a lost response is also valid when the desired values are present.
CREATE FUNCTION public.edit_company(
  p_id uuid, p_original jsonb, p_changes jsonb
) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  company public.companies%ROWTYPE;
  field_name text;
BEGIN
  SELECT c.* INTO company FROM public.companies c
  WHERE c.id = p_id AND c.owner_id = auth.uid() FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Company profile not found.';
  END IF;

  FOR field_name IN SELECT jsonb_object_keys(p_changes) LOOP
    IF field_name NOT IN ('name', 'description', 'category_id', 'city', 'country',
        'website', 'num_partners', 'employees_count', 'products_services') THEN
      RAISE EXCEPTION 'Unknown company field';
    END IF;
    IF to_jsonb(company) -> field_name IS DISTINCT FROM p_original -> field_name
      AND to_jsonb(company) -> field_name IS DISTINCT FROM p_changes -> field_name THEN
      RETURN false;
    END IF;
  END LOOP;

  company := jsonb_populate_record(company, p_changes);
  UPDATE public.companies SET
    name = company.name, description = company.description, category_id = company.category_id,
    city = company.city, country = company.country, website = company.website,
    num_partners = company.num_partners, employees_count = company.employees_count,
    products_services = company.products_services
  WHERE id = p_id AND owner_id = auth.uid();
  RETURN FOUND;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.edit_company(uuid, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.edit_company(uuid, jsonb, jsonb) TO authenticated;

CREATE INDEX requests_customer_by_date
  ON public.service_requests (customer_id, created_at DESC NULLS LAST, id);
