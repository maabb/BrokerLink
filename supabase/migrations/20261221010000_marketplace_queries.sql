-- Preserve literal, case-insensitive matches across fields. Filter before the
-- API applies ordering and pagination. No text input becomes SQL or a pattern.
CREATE FUNCTION public.search_companies(terms text[])
RETURNS SETOF public.companies
LANGUAGE sql STABLE SECURITY INVOKER
AS $$
  SELECT c.*
  FROM public.companies AS c
  LEFT JOIN public.categories AS cat ON cat.id = c.category_id
  WHERE NOT EXISTS (
    SELECT 1 FROM unnest(terms) AS t(word)
    WHERE strpos(lower(concat_ws(' ', c.name, c.description, c.city, c.country,
      array_to_string(c.products_services, ' '), cat.name)), lower(t.word)) = 0
  );
$$;

REVOKE ALL ON FUNCTION public.search_companies(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_companies(text[]) TO anon, authenticated;

CREATE INDEX companies_by_deals ON public.companies (deal_count DESC, id);
CREATE INDEX requests_open_by_date ON public.service_requests (created_at DESC NULLS LAST, id)
  WHERE status = 'open';
CREATE INDEX reviews_by_customer ON public.reviews (customer_id, id);

-- Only aggregate the existing public review fields, including older pages.
CREATE VIEW public.company_rating_counts WITH (security_invoker = true) AS
SELECT company_id, rating, count(*) AS total
FROM public.company_reviews
GROUP BY company_id, rating;
GRANT SELECT ON public.company_rating_counts TO anon, authenticated;

CREATE INDEX reviews_by_company_date ON public.reviews (company_id, created_at DESC, id);
