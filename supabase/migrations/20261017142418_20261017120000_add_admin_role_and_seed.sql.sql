/*
# Admin role

1. Plain-English summary
   - Adds an ADMIN role alongside customer and provider. No existing rows are changed.
   - The admin account is NOT created here. Creating it requires a password, and
     credentials must never be committed to a public repository. Run the
     gitignored `npm run setup:admin` script with values from `.env.local` instead.
   - The demo company is seeded only if an admin profile already exists. When the
     setup script runs first, it seeds the company itself.

2. Modified tables
   - `profiles`: the `role` check now also allows 'admin'
     (customer | provider | admin).

3. Security
   - No new policies needed: profiles and companies are already publicly
     readable, and only the owner can modify the company. The admin portal
     reads the same public data but is gated in the app by the admin role.
*/

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('customer', 'provider', 'admin'));

-- Seed the demo company only when an admin account has already been created.
-- The setup script performs the same seed using server-only configuration.
DO $$
DECLARE
  admin_id uuid;
BEGIN
  SELECT id INTO admin_id FROM public.profiles WHERE role = 'admin' ORDER BY created_at LIMIT 1;

  IF admin_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.companies WHERE name = 'Aliif Software') THEN
    INSERT INTO public.companies (
      owner_id, name, description, category_id, num_partners, employees_count, products_services
    )
    SELECT
      admin_id,
      'Aliif Software',
      'Idea to product. We design, build and ship custom software — from first concept to a production-ready product.',
      c.id, 3, 12,
      ARRAY['Web applications', 'Mobile apps', 'Product design', 'MVP development']
    FROM public.categories c
    WHERE c.slug = 'software-development';
  END IF;
END $$;
