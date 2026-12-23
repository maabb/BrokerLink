-- Providers lose access to a request when it closes. Keep the title on
-- their proposal so the history still identifies the work they quoted.
ALTER TABLE public.proposals ADD COLUMN request_title text;
UPDATE public.proposals p SET request_title = r.title
FROM public.service_requests r WHERE r.id = p.request_id;

-- Reuse the existing before-insert trigger and its request lock.
CREATE OR REPLACE FUNCTION public.require_open_proposal_request() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  SELECT r.title INTO NEW.request_title FROM public.service_requests r
  WHERE r.id = NEW.request_id AND r.status = 'open' FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This request is no longer open';
  END IF;
  RETURN NEW;
END;
$$;

NOTIFY pgrst, 'reload schema';
