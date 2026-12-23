-- Run through psql as postgres on a disposable, fully migrated local instance.
-- No fixtures or profile changes survive the transaction.
\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE
  buyer uuid := gen_random_uuid();
  seller uuid := gen_random_uuid();
  other_buyer uuid := gen_random_uuid();
  company uuid;
  request uuid;
  offer uuid;
  deal uuid;
  legacy_offer uuid;
  saved boolean;
BEGIN
  INSERT INTO auth.users (id, raw_user_meta_data) VALUES
    (buyer, '{"role":"customer","full_name":"Buyer"}'),
    (other_buyer, '{"role":"customer","full_name":"Other"}'),
    (seller, '{"role":"provider","full_name":"Provider"}');

  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', seller::text, true);
  INSERT INTO public.companies(name, city) VALUES ('Test studio', NULL) RETURNING id INTO company;
  saved := public.edit_company(company, '{"city":null}', '{"city":"Galway"}');
  ASSERT saved;
  ASSERT public.edit_company(company, '{"city":null}', '{"city":"Galway"}'), 'Lost response retry failed';
  ASSERT NOT public.edit_company(company, '{"city":null,"name":"Test studio"}',
    '{"city":"Limerick","name":"Conflict"}'), 'A stale edit overwrote another edit';
  ASSERT (SELECT city = 'Galway' AND name = 'Test studio' FROM public.companies WHERE id = company);

  PERFORM set_config('request.jwt.claim.sub', buyer::text, true);
  BEGIN
    PERFORM public.edit_company(company, '{"city":"Galway"}', '{"city":"Dublin"}');
    RAISE EXCEPTION 'Non-owner edit was not rejected';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Company profile not found.' THEN RAISE; END IF;
  END;
  INSERT INTO public.service_requests(title) VALUES ('Build a website') RETURNING id INTO request;
  PERFORM set_config('request.jwt.claim.sub', seller::text, true);
  INSERT INTO public.proposals(request_id, company_id, price, message)
    VALUES (request, company, 42, 'Initial') RETURNING id INTO offer;
  UPDATE public.proposals SET price = 117, message = 'Revised' WHERE id = offer;

  PERFORM set_config('request.jwt.claim.sub', other_buyer::text, true);
  ASSERT NOT EXISTS (SELECT FROM public.proposals WHERE id = offer);
  BEGIN
    PERFORM public.accept_proposal(offer, 117, 'Revised');
    RAISE EXCEPTION 'Unrelated customer accepted an offer';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub', buyer::text, true);
  BEGIN
    PERFORM public.accept_proposal(offer, 42, 'Initial');
    RAISE EXCEPTION 'Changed offer was accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'This proposal changed.%' THEN RAISE; END IF;
  END;
  ASSERT (SELECT status = 'open' FROM public.service_requests WHERE id = request);
  ASSERT (SELECT status = 'pending' FROM public.proposals WHERE id = offer);
  ASSERT NOT EXISTS (SELECT FROM public.deals WHERE request_id = request);
  ASSERT (SELECT deal_count = 0 FROM public.companies WHERE id = company);

  deal := public.accept_proposal(offer, 117, 'Revised');
  ASSERT public.accept_proposal(offer, 117, 'Revised') = deal;
  ASSERT public.accept_proposal(offer) = deal, 'Original RPC must remain idempotent';
  ASSERT (SELECT count(*) = 1 FROM public.deals WHERE request_id = request);
  INSERT INTO public.reviews(deal_id, company_id, rating) VALUES (deal, company, 5);
  ASSERT (SELECT deal_count = 1 AND avg_rating = 5 AND review_count = 1 FROM public.companies WHERE id = company);

  PERFORM set_config('request.jwt.claim.sub', seller::text, true);
  ASSERT NOT EXISTS (SELECT FROM public.service_requests WHERE id = request);
  ASSERT (SELECT request_title = 'Build a website' FROM public.proposals WHERE id = offer);
  PERFORM set_config('request.jwt.claim.sub', buyer::text, true);
  INSERT INTO public.service_requests(title) VALUES ('Old request') RETURNING id INTO request;
  PERFORM set_config('request.jwt.claim.sub', seller::text, true);
  INSERT INTO public.proposals(request_id, company_id, price, message)
    VALUES (request, company, NULL, NULL) RETURNING id INTO legacy_offer;
  PERFORM set_config('request.jwt.claim.sub', buyer::text, true);
  ASSERT public.accept_proposal(legacy_offer, NULL, NULL) IS NOT NULL;
  RESET ROLE;
END;
$$;
ROLLBACK;
