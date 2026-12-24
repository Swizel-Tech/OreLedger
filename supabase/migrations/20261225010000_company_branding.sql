-- ============================================================================
-- EACH COMPANY'S OWN LOOK
-- A logo and two colours, kept with the company's settings. The app shows them
-- in place of the Mineralserv ones for that company's people.
-- Safe to run more than once.
-- ============================================================================

alter table public.settings
  -- The logo as a small picture (the app shrinks it before saving), not a link to a file.
  add column if not exists brand_logo text
    check (brand_logo is null or (brand_logo like 'data:image/%' and length(brand_logo) <= 400000)),
  -- Buttons, links and highlights.
  add column if not exists brand_color text check (brand_color is null or brand_color ~ '^#[0-9a-fA-F]{6}$'),
  -- The side menu.
  add column if not exists menu_color text check (menu_color is null or menu_color ~ '^#[0-9a-fA-F]{6}$');

notify pgrst, 'reload schema';
