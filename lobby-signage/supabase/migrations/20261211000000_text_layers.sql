-- Lobby TV: text on top of any slide, and more slide templates.
--   * design.layers holds up to 6 text boxes (with their animations) for any slide, so a
--     design can now be larger: an end-credits list of names fits comfortably.
--   * New text slide templates: Big Type, Spotlight, Final Score and Clean.
-- Safe to run more than once.

alter table public.playlist_items drop constraint if exists playlist_items_template_check;
alter table public.playlist_items add constraint playlist_items_template_check
  check (template in (
    'classic', 'center', 'split', 'game', 'stat', 'countdown', 'quote', 'poster',
    'bigtype', 'spotlight', 'score', 'minimal'
  ));

alter table public.playlist_items drop constraint if exists playlist_items_design_check;
alter table public.playlist_items add constraint playlist_items_design_check
  check (jsonb_typeof(design) = 'object' and octet_length(design::text) <= 16000);
