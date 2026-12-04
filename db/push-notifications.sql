-- ═══════════════════════════════════════════════════════════════════════════
-- Website push notifications
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Guests who tap "Turn on notifications" on the website (any page except the
-- admin, Pop Up Zone, competitions and Passport, which has its own) get a row
-- in push_subscriptions: the browser's push address and its two keys.
--
-- Nothing is ever sent automatically. An admin writes each notification on
-- the admin Notifications page (title, message, optional picture, the page a
-- tap opens) and sends it now or schedules it; each one is a row in
-- push_notifications with how many devices it reached and how many tapped it.
--
-- Only the server (service-role key) touches these tables. RLS is on with no
-- policies, so the public anon key can neither read nor write them.
--
-- Additive and idempotent — safe to run more than once.
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists public.push_subscriptions (
  id            uuid        primary key default gen_random_uuid(),
  endpoint      text        not null,
  p256dh        text        not null,
  auth          text        not null,
  -- "iPhone", "Android", "Mac", "Windows"… for the subscriber counts.
  platform      text        not null default 'Other',
  -- A device an admin marked for test sends ("Send test to my devices").
  is_tester     boolean     not null default false,
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now()
);

create unique index if not exists push_subscriptions_endpoint_key
  on public.push_subscriptions (endpoint);

alter table public.push_subscriptions enable row level security;

create table if not exists public.push_notifications (
  id           uuid        primary key default gen_random_uuid(),
  title        text        not null,
  body         text        not null default '',
  image_url    text,
  -- A path on this site, e.g. "/events" or "/events/123".
  url          text        not null default '/',
  -- scheduled → sending → sent (or failed); scheduled → cancelled; test sends are "test".
  status       text        not null default 'scheduled'
               check (status in ('scheduled', 'sending', 'sent', 'failed', 'cancelled', 'test')),
  send_at      timestamptz not null default now(),
  sent_at      timestamptz,
  created_by   text,
  recipients   integer     not null default 0,
  delivered    integer     not null default 0,
  failed       integer     not null default 0,
  clicks       integer     not null default 0,
  created_at   timestamptz not null default now()
);

create index if not exists push_notifications_status_send_at
  on public.push_notifications (status, send_at);

alter table public.push_notifications enable row level security;

-- One tap on a notification: +1, without a read-then-write race.
create or replace function public.push_notification_click(nid uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.push_notifications set clicks = clicks + 1 where id = nid;
$$;

revoke all on function public.push_notification_click(uuid) from public, anon, authenticated;
grant execute on function public.push_notification_click(uuid) to service_role;
