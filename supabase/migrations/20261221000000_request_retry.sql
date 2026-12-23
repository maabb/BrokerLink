-- A retry of one form submission reuses its UUID. The primary key prevents
-- duplicate inserts and the existing customer ownership policy still applies.
GRANT INSERT (id) ON public.service_requests TO authenticated;
