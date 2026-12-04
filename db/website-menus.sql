-- ═══════════════════════════════════════════════════════════════════════════
-- Website menus: chapters live from Toast and the Bible, and coming soon
-- ═══════════════════════════════════════════════════════════════════════════
--
-- menu_tabs.kind        adds 'toast' (text menu live from Toast) and 'bible'
--                       (cocktail cards from Bible testament chapters)
-- menu_tabs.launch_at   coming soon: before this moment the chapter shows as a
--                       preview with its launch date; after it, as a normal one
-- menu_tabs.replaces_tab_id  the chapter hidden automatically once this launches
-- menu_tabs.live        per chapter: Toast menus / sections, show prices,
--                       Bible chapters, photos picked (src/lib/barmenu)
--
-- website_menu_cache    the last good copy of what the Bible sent (the Toast
--                       feed, testament chapters), so /menu never goes blank if
--                       the Bible can't be reached. Server-only (RLS, no policies).
--
-- Additive and idempotent — safe to run more than once.
-- ═══════════════════════════════════════════════════════════════════════════

alter table menu_tabs add column if not exists launch_at timestamptz;
alter table menu_tabs add column if not exists replaces_tab_id text;
alter table menu_tabs add column if not exists live jsonb;

create table if not exists website_menu_cache (
  key text primary key,
  data jsonb not null default '{}'::jsonb,
  hash text,
  saved_at timestamptz default now()
);
alter table website_menu_cache enable row level security;
