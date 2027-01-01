-- Dankerode / HeimatNetz: erweiterte Funktionen
-- Idempotente Migration, aus dem kompilierten App-Code abgeleitet.
-- Mehrfaches Ausfuehren ist vorgesehen: create/add if not exists,
-- Policies werden per drop policy if exists + create ersetzt.
-- WICHTIG: Vor dem Ausfuehren bestehendes Schema pruefen (siehe BACKEND-MIGRATION.md).
-- Diese Datei enthaelt keine Zugangsdaten.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tabellen (nur anlegen, falls sie noch nicht existieren)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Mitglied',
  hometown text,
  bio text,
  avatar_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null default '',
  hometown text,
  category text,
  image_key text,
  operation_id uuid,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '',
  description text,
  location text,
  category text,
  visibility text not null default 'region',
  starts_at timestamptz not null default now(),
  latitude double precision,
  longitude double precision,
  image_key text,
  operation_id uuid,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.event_attendees (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create table if not exists public.event_reminders (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  remind_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.blocks (
  user_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_id)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reason text not null default '',
  post_id uuid references public.posts(id) on delete set null,
  event_id uuid references public.events(id) on delete set null,
  reported_user_id uuid references auth.users(id) on delete set null,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  body text not null default '',
  image_key text,
  operation_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_groups (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.chat_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.chat_groups(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null default '',
  image_key text,
  operation_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.group_reads (
  message_id uuid not null references public.group_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create table if not exists public.friend_locations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  locality text not null default '',
  lat double precision not null default 0,
  lng double precision not null default 0,
  updated_at timestamptz not null default now()
);

-- Die App macht upsert ohne onConflict: endpoint muss Primaerschluessel sein,
-- sonst wuerden bei jedem Aktivieren doppelte Push-Abos entstehen.
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null default '',
  auth text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Spalten ergaenzen, falls Tabellen schon existieren (erweiterte Funktionen)
-- ---------------------------------------------------------------------------
alter table public.profiles add column if not exists display_name text;
alter table public.profiles add column if not exists hometown text;
alter table public.profiles add column if not exists bio text;
alter table public.profiles add column if not exists avatar_key text;
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

alter table public.posts add column if not exists hometown text;
alter table public.posts add column if not exists category text;
alter table public.posts add column if not exists image_key text;
alter table public.posts add column if not exists operation_id uuid;
alter table public.posts add column if not exists hidden boolean not null default false;
alter table public.posts add column if not exists updated_at timestamptz not null default now();

alter table public.comments add column if not exists created_at timestamptz not null default now();
alter table public.likes add column if not exists created_at timestamptz not null default now();

alter table public.events add column if not exists description text;
alter table public.events add column if not exists location text;
alter table public.events add column if not exists category text;
alter table public.events add column if not exists visibility text not null default 'region';
alter table public.events add column if not exists latitude double precision;
alter table public.events add column if not exists longitude double precision;
alter table public.events add column if not exists image_key text;
alter table public.events add column if not exists operation_id uuid;
alter table public.events add column if not exists hidden boolean not null default false;
alter table public.events add column if not exists updated_at timestamptz not null default now();

alter table public.event_reminders add column if not exists remind_at timestamptz;
alter table public.friendships add column if not exists status text not null default 'pending';
alter table public.friendships add column if not exists updated_at timestamptz not null default now();
alter table public.reports add column if not exists post_id uuid;
alter table public.reports add column if not exists event_id uuid;
alter table public.reports add column if not exists reported_user_id uuid;
alter table public.reports add column if not exists status text not null default 'open';
alter table public.reports add column if not exists updated_at timestamptz not null default now();

alter table public.messages add column if not exists image_key text;
alter table public.messages add column if not exists operation_id uuid;
alter table public.messages add column if not exists read_at timestamptz;

alter table public.chat_groups add column if not exists title text;
alter table public.chat_groups add column if not exists created_by uuid;
alter table public.chat_groups add column if not exists updated_at timestamptz not null default now();
alter table public.group_members add column if not exists joined_at timestamptz not null default now();
alter table public.group_messages add column if not exists image_key text;
alter table public.group_messages add column if not exists operation_id uuid;
alter table public.group_reads add column if not exists read_at timestamptz not null default now();

alter table public.friend_locations add column if not exists locality text;
alter table public.friend_locations add column if not exists lat double precision;
alter table public.friend_locations add column if not exists lng double precision;
alter table public.friend_locations add column if not exists updated_at timestamptz not null default now();

alter table public.push_subscriptions add column if not exists p256dh text;
alter table public.push_subscriptions add column if not exists auth text;
alter table public.push_subscriptions add column if not exists updated_at timestamptz not null default now();

-- Wertebereiche aus der App: Sichtbarkeit region|friends, Freundschaft
-- pending|accepted, Meldung open|resolved, Rollen moderator|admin.
-- Nur setzen, wenn der Constraint noch nicht existiert und keine
-- abweichenden Altwerte den Lauf abbrechen wuerden, bitte vorher pruefen.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'events_visibility_check') then
    alter table public.events add constraint events_visibility_check
      check (visibility in ('region', 'friends'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'friendships_status_check') then
    alter table public.friendships add constraint friendships_status_check
      check (status in ('pending', 'accepted'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'reports_status_check') then
    alter table public.reports add constraint reports_status_check
      check (status in ('open', 'resolved'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'user_roles_role_check') then
    alter table public.user_roles add constraint user_roles_role_check
      check (role in ('moderator', 'admin'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'friendships_not_self_check') then
    alter table public.friendships add constraint friendships_not_self_check
      check (requester_id <> recipient_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'blocks_not_self_check') then
    alter table public.blocks add constraint blocks_not_self_check
      check (user_id <> blocked_id);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Indizes inkl. Unique-Ziele fuer die Upserts der App
-- (posts/events: user_id+operation_id, messages/group_messages:
--  sender_id+operation_id, group_reads: message_id+user_id)
-- ---------------------------------------------------------------------------
create unique index if not exists posts_user_operation_uidx on public.posts (user_id, operation_id);
create unique index if not exists events_user_operation_uidx on public.events (user_id, operation_id);
create unique index if not exists messages_sender_operation_uidx on public.messages (sender_id, operation_id);
create unique index if not exists group_messages_sender_operation_uidx on public.group_messages (sender_id, operation_id);
create unique index if not exists group_reads_message_user_uidx on public.group_reads (message_id, user_id);
create unique index if not exists event_attendees_event_user_uidx on public.event_attendees (event_id, user_id);
create unique index if not exists event_reminders_event_user_uidx on public.event_reminders (event_id, user_id);
create unique index if not exists likes_post_user_uidx on public.likes (post_id, user_id);
create unique index if not exists blocks_user_blocked_uidx on public.blocks (user_id, blocked_id);
create unique index if not exists group_members_group_user_uidx on public.group_members (group_id, user_id);
create unique index if not exists push_subscriptions_endpoint_uidx on public.push_subscriptions (endpoint);
create unique index if not exists friendships_pair_uidx
  on public.friendships (least(requester_id, recipient_id), greatest(requester_id, recipient_id));

create index if not exists profiles_display_name_idx on public.profiles (display_name);
create index if not exists posts_created_idx on public.posts (created_at desc);
create index if not exists posts_category_idx on public.posts (category);
create index if not exists comments_post_created_idx on public.comments (post_id, created_at);
create index if not exists events_starts_idx on public.events (starts_at);
create index if not exists events_geo_idx on public.events (latitude, longitude);
create index if not exists friendships_requester_idx on public.friendships (requester_id);
create index if not exists friendships_recipient_idx on public.friendships (recipient_id);
create index if not exists messages_pair_created_idx on public.messages (sender_id, recipient_id, created_at desc);
create index if not exists messages_recipient_unread_idx on public.messages (recipient_id, read_at);
create index if not exists group_messages_group_created_idx on public.group_messages (group_id, created_at desc);
create index if not exists reports_status_created_idx on public.reports (status, created_at desc);
create index if not exists event_reminders_remind_idx on public.event_reminders (remind_at);

-- ---------------------------------------------------------------------------
-- Hilfsfunktionen fuer Policies und RPCs
-- ---------------------------------------------------------------------------
create or replace function public.is_moderator()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role in ('moderator', 'admin')
  );
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester_id = a and recipient_id = b)
        or (requester_id = b and recipient_id = a))
  );
$$;

create or replace function public.is_blocked_either(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.blocks
    where (user_id = a and blocked_id = b)
       or (user_id = b and blocked_id = a)
  );
$$;

create or replace function public.is_group_member(gid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.group_members
    where group_id = gid and user_id = auth.uid()
  );
$$;

-- Profil automatisch bei Registrierung anlegen (display_name aus Metadaten)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), 'Mitglied'))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Bestehende Nutzer ohne Profil nachtragen
insert into public.profiles (id, display_name)
select u.id, coalesce(nullif(u.raw_user_meta_data ->> 'display_name', ''), 'Mitglied')
from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- RPCs, die die App aufruft
-- ---------------------------------------------------------------------------
create or replace function public.accept_friendship(request_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  update public.friendships
     set status = 'accepted', updated_at = now()
   where id = request_id
     and recipient_id = auth.uid()
     and status = 'pending';
  if not found then raise exception 'Anfrage nicht gefunden'; end if;
end;
$$;

create or replace function public.create_chat_group(group_title text, member_ids uuid[])
returns uuid language plpgsql security definer set search_path = public as $$
declare
  gid uuid;
  members uuid[];
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  if group_title is null or length(trim(group_title)) < 2 or length(trim(group_title)) > 80 then
    raise exception 'Ungueltiger Gruppenname';
  end if;
  -- Ersteller immer aufnehmen, Duplikate entfernen, max. 31 Personen
  select array_agg(distinct m) into members
  from unnest(coalesce(member_ids, '{}'::uuid[]) || auth.uid()) as m;
  if members is null or array_length(members, 1) < 2 or array_length(members, 1) > 31 then
    raise exception 'Ungueltige Mitgliederzahl';
  end if;
  insert into public.chat_groups (title, created_by)
  values (trim(group_title), auth.uid())
  returning id into gid;
  insert into public.group_members (group_id, user_id)
  select gid, m from unnest(members) as m
  on conflict (group_id, user_id) do nothing;
  return gid;
end;
$$;

create or replace function public.leave_chat_group(gid uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  delete from public.group_members where group_id = gid and user_id = auth.uid();
  -- Leere Gruppe aufraeumen
  delete from public.chat_groups g
   where g.id = gid
     and not exists (select 1 from public.group_members gm where gm.group_id = g.id);
end;
$$;

create or replace function public.set_moderator(target_id uuid, enable boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Nur Administratoren'; end if;
  if enable then
    insert into public.user_roles (user_id, role) values (target_id, 'moderator')
    on conflict (user_id, role) do nothing;
  else
    delete from public.user_roles where user_id = target_id and role = 'moderator';
  end if;
end;
$$;

-- Events im Umkreis (Haversine), Sichtbarkeit wie in der Events-Policy
create or replace function public.nearby_events(lat double precision, lng double precision, radius_km double precision)
returns setof public.events language sql stable security definer set search_path = public as $$
  select e.*
  from public.events e
  where auth.uid() is not null
    and e.latitude is not null and e.longitude is not null
    and e.hidden = false
    and e.starts_at >= now()
    and (e.visibility = 'region'
         or e.user_id = auth.uid()
         or public.are_friends(e.user_id, auth.uid()))
    and 6371 * acos(least(1, greatest(-1,
          cos(radians(lat)) * cos(radians(e.latitude)) *
          cos(radians(e.longitude) - radians(lng)) +
          sin(radians(lat)) * sin(radians(e.latitude))
        ))) <= greatest(radius_km, 0)
  order by e.starts_at
  limit 100;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security aktivieren
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.likes enable row level security;
alter table public.comments enable row level security;
alter table public.events enable row level security;
alter table public.event_attendees enable row level security;
alter table public.event_reminders enable row level security;
alter table public.friendships enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.user_roles enable row level security;
alter table public.messages enable row level security;
alter table public.chat_groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_messages enable row level security;
alter table public.group_reads enable row level security;
alter table public.friend_locations enable row level security;
alter table public.push_subscriptions enable row level security;

grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on all tables in schema public from anon;
revoke execute on function public.accept_friendship(uuid) from public, anon;
revoke execute on function public.create_chat_group(text, uuid[]) from public, anon;
revoke execute on function public.leave_chat_group(uuid) from public, anon;
revoke execute on function public.set_moderator(uuid, boolean) from public, anon;
revoke execute on function public.nearby_events(double precision, double precision, double precision) from public, anon;
grant execute on function public.accept_friendship(uuid) to authenticated;
grant execute on function public.create_chat_group(text, uuid[]) to authenticated;
grant execute on function public.leave_chat_group(uuid) to authenticated;
grant execute on function public.set_moderator(uuid, boolean) to authenticated;
grant execute on function public.nearby_events(double precision, double precision, double precision) to authenticated;

-- ---------------------------------------------------------------------------
-- Policies (ersetzen vorhandene gleichnamige Policies)
-- ---------------------------------------------------------------------------
drop policy if exists profiles_select_authenticated on public.profiles;
create policy profiles_select_authenticated on public.profiles for select to authenticated
  using (auth.uid() is not null);
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles for insert to authenticated
  with check (id = auth.uid());
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());
drop policy if exists posts_select_visible on public.posts;
create policy posts_select_visible on public.posts for select to authenticated
  using (auth.uid() is not null and (hidden = false or user_id = auth.uid() or public.is_moderator()) and not public.is_blocked_either(user_id, auth.uid()));
drop policy if exists posts_insert_own on public.posts;
create policy posts_insert_own on public.posts for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists posts_update_own_or_moderator on public.posts;
create policy posts_update_own_or_moderator on public.posts for update to authenticated
  using (user_id = auth.uid() or public.is_moderator())
  with check (user_id = auth.uid() or public.is_moderator());
drop policy if exists posts_delete_own_or_moderator on public.posts;
create policy posts_delete_own_or_moderator on public.posts for delete to authenticated
  using (user_id = auth.uid() or public.is_moderator());
drop policy if exists likes_select_authenticated on public.likes;
create policy likes_select_authenticated on public.likes for select to authenticated
  using (auth.uid() is not null);
drop policy if exists likes_insert_own on public.likes;
create policy likes_insert_own on public.likes for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists likes_delete_own on public.likes;
create policy likes_delete_own on public.likes for delete to authenticated
  using (user_id = auth.uid());
drop policy if exists comments_select_authenticated on public.comments;
create policy comments_select_authenticated on public.comments for select to authenticated
  using (auth.uid() is not null and not public.is_blocked_either(user_id, auth.uid()));
drop policy if exists comments_insert_own on public.comments;
create policy comments_insert_own on public.comments for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists comments_delete_own_or_moderator on public.comments;
create policy comments_delete_own_or_moderator on public.comments for delete to authenticated
  using (user_id = auth.uid() or public.is_moderator());
drop policy if exists events_select_visible on public.events;
create policy events_select_visible on public.events for select to authenticated
  using (auth.uid() is not null and (hidden = false or user_id = auth.uid() or public.is_moderator()) and (visibility = 'region' or user_id = auth.uid() or public.are_friends(user_id, auth.uid()) or public.is_moderator()) and not public.is_blocked_either(user_id, auth.uid()));
drop policy if exists events_insert_own on public.events;
create policy events_insert_own on public.events for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists events_update_own_or_moderator on public.events;
create policy events_update_own_or_moderator on public.events for update to authenticated
  using (user_id = auth.uid() or public.is_moderator())
  with check (user_id = auth.uid() or public.is_moderator());
drop policy if exists events_delete_own on public.events;
create policy events_delete_own on public.events for delete to authenticated
  using (user_id = auth.uid() or public.is_moderator());
drop policy if exists event_attendees_select_authenticated on public.event_attendees;
create policy event_attendees_select_authenticated on public.event_attendees for select to authenticated
  using (auth.uid() is not null);
drop policy if exists event_attendees_insert_own on public.event_attendees;
create policy event_attendees_insert_own on public.event_attendees for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists event_attendees_delete_own on public.event_attendees;
create policy event_attendees_delete_own on public.event_attendees for delete to authenticated
  using (user_id = auth.uid());
drop policy if exists event_reminders_select_own on public.event_reminders;
create policy event_reminders_select_own on public.event_reminders for select to authenticated
  using (user_id = auth.uid());
drop policy if exists event_reminders_insert_own on public.event_reminders;
create policy event_reminders_insert_own on public.event_reminders for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists event_reminders_update_own on public.event_reminders;
create policy event_reminders_update_own on public.event_reminders for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
drop policy if exists event_reminders_delete_own on public.event_reminders;
create policy event_reminders_delete_own on public.event_reminders for delete to authenticated
  using (user_id = auth.uid());
drop policy if exists friendships_select_participants on public.friendships;
create policy friendships_select_participants on public.friendships for select to authenticated
  using (requester_id = auth.uid() or recipient_id = auth.uid());
drop policy if exists friendships_insert_own_request on public.friendships;
create policy friendships_insert_own_request on public.friendships for insert to authenticated
  with check (requester_id = auth.uid() and status = 'pending' and not public.is_blocked_either(requester_id, recipient_id));
drop policy if exists friendships_delete_participants on public.friendships;
create policy friendships_delete_participants on public.friendships for delete to authenticated
  using (requester_id = auth.uid() or recipient_id = auth.uid());
drop policy if exists blocks_select_own on public.blocks;
create policy blocks_select_own on public.blocks for select to authenticated
  using (user_id = auth.uid());
drop policy if exists blocks_insert_own on public.blocks;
create policy blocks_insert_own on public.blocks for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists blocks_delete_own on public.blocks;
create policy blocks_delete_own on public.blocks for delete to authenticated
  using (user_id = auth.uid());
drop policy if exists reports_select_own_or_moderator on public.reports;
create policy reports_select_own_or_moderator on public.reports for select to authenticated
  using (user_id = auth.uid() or public.is_moderator());
drop policy if exists reports_insert_own on public.reports;
create policy reports_insert_own on public.reports for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists reports_update_moderator on public.reports;
create policy reports_update_moderator on public.reports for update to authenticated
  using (public.is_moderator())
  with check (public.is_moderator());
drop policy if exists user_roles_select_own_or_moderator on public.user_roles;
create policy user_roles_select_own_or_moderator on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.is_moderator());
drop policy if exists messages_select_participants on public.messages;
create policy messages_select_participants on public.messages for select to authenticated
  using (sender_id = auth.uid() or recipient_id = auth.uid());
drop policy if exists messages_insert_own on public.messages;
create policy messages_insert_own on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and not public.is_blocked_either(sender_id, recipient_id));
drop policy if exists messages_update_recipient_read on public.messages;
create policy messages_update_recipient_read on public.messages for update to authenticated
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());
drop policy if exists chat_groups_select_members on public.chat_groups;
create policy chat_groups_select_members on public.chat_groups for select to authenticated
  using (public.is_group_member(id));
drop policy if exists chat_groups_update_members on public.chat_groups;
create policy chat_groups_update_members on public.chat_groups for update to authenticated
  using (public.is_group_member(id))
  with check (public.is_group_member(id));
drop policy if exists group_members_select_members on public.group_members;
create policy group_members_select_members on public.group_members for select to authenticated
  using (public.is_group_member(group_id));
drop policy if exists group_members_delete_own on public.group_members;
create policy group_members_delete_own on public.group_members for delete to authenticated
  using (user_id = auth.uid());
drop policy if exists group_messages_select_members on public.group_messages;
create policy group_messages_select_members on public.group_messages for select to authenticated
  using (public.is_group_member(group_id));
drop policy if exists group_messages_insert_own_member on public.group_messages;
create policy group_messages_insert_own_member on public.group_messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_group_member(group_id));
drop policy if exists group_reads_select_members on public.group_reads;
create policy group_reads_select_members on public.group_reads for select to authenticated
  using (exists (select 1 from public.group_messages gm where gm.id = message_id and public.is_group_member(gm.group_id)));
drop policy if exists group_reads_insert_own on public.group_reads;
create policy group_reads_insert_own on public.group_reads for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.group_messages gm where gm.id = message_id and public.is_group_member(gm.group_id)));
drop policy if exists friend_locations_select_friends on public.friend_locations;
create policy friend_locations_select_friends on public.friend_locations for select to authenticated
  using (user_id = auth.uid() or public.are_friends(user_id, auth.uid()));
drop policy if exists friend_locations_insert_own on public.friend_locations;
create policy friend_locations_insert_own on public.friend_locations for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists friend_locations_update_own on public.friend_locations;
create policy friend_locations_update_own on public.friend_locations for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
drop policy if exists friend_locations_delete_own on public.friend_locations;
create policy friend_locations_delete_own on public.friend_locations for delete to authenticated
  using (user_id = auth.uid());
drop policy if exists push_subscriptions_select_own on public.push_subscriptions;
create policy push_subscriptions_select_own on public.push_subscriptions for select to authenticated
  using (user_id = auth.uid());
drop policy if exists push_subscriptions_insert_own on public.push_subscriptions;
create policy push_subscriptions_insert_own on public.push_subscriptions for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists push_subscriptions_update_own on public.push_subscriptions;
create policy push_subscriptions_update_own on public.push_subscriptions for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
drop policy if exists push_subscriptions_delete_own on public.push_subscriptions;
create policy push_subscriptions_delete_own on public.push_subscriptions for delete to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Storage: privater Medien-Bucket der App (Pfad: <user-uuid>/<uuid>.jpg)
-- Die App laedt JPEGs bis 5 MB hoch und liest sie per signierter URL.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('heimat-media', 'heimat-media', false, 5242880, array['image/jpeg'])
on conflict (id) do update
  set public = false,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg'];

-- Lesen fuer angemeldete Nutzer (signierte URLs). Die Dateinamen sind
-- zufaellige UUIDs; strenger waere nur mit Berechtigungspruefung pro
-- Beitrag/Event/Nachricht moeglich, siehe BACKEND-MIGRATION.md.
drop policy if exists heimat_media_select_authenticated on storage.objects;
create policy heimat_media_select_authenticated on storage.objects
  for select to authenticated
  using (bucket_id = 'heimat-media');

drop policy if exists heimat_media_insert_own_folder on storage.objects;
create policy heimat_media_insert_own_folder on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'heimat-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists heimat_media_update_own_folder on storage.objects;
create policy heimat_media_update_own_folder on storage.objects
  for update to authenticated
  using (
    bucket_id = 'heimat-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'heimat-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists heimat_media_delete_own_folder on storage.objects;
create policy heimat_media_delete_own_folder on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'heimat-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ---------------------------------------------------------------------------
-- Realtime fuer die Tabellen, die die App per postgres_changes abonniert
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array[
      'posts','likes','comments','events','event_attendees','friendships',
      'blocks','profiles','friend_locations','chat_groups','group_members',
      'group_messages','group_reads','messages'
    ] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public' and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
