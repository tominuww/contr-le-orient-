-- =====================================================================
--  Contrôle orienté : base Supabase
--  À coller en entier dans Supabase → SQL Editor → New query → Run (une seule fois).
--  Le premier compte créé sur le site devient le responsable (admin) ;
--  les suivants ont besoin d'un code d'invitation créé par le responsable.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- Comptes de l'appli (un par personne)
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  username   text unique not null check (username ~ '^[a-z0-9._-]{3,24}$'),
  role       text not null default 'coach' check (role in ('admin','coach')),
  invite     text,
  created_at timestamptz not null default now()
);

-- Tous les documents de l'appli : une ligne par document
--   col = 'data/users/<id>/lists/<collection>' (carnet privé), 'data/users/<id>' (session),
--         'codes', 'partage', 'sessions'
create table if not exists public.docs (
  col        text not null,
  id         text not null,
  owner      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (col, id)
);

alter table public.profiles enable row level security;
alter table public.docs     enable row level security;

-- ---------- fonctions utilitaires ----------
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public, pg_temp as
$$ select exists (select 1 from profiles where id = auth.uid()) $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public, pg_temp as
$$ select exists (select 1 from profiles where id = auth.uid() and role = 'admin') $$;

create or replace function public.admin_exists() returns boolean
language sql stable security definer set search_path = public, pg_temp as
$$ select exists (select 1 from profiles where role = 'admin') $$;

create or replace function public.code_exists(c text) returns boolean
language sql stable security definer set search_path = public, pg_temp as
$$ select exists (select 1 from docs where col = 'codes' and id = upper(c)) $$;

-- le carnet privé de l'utilisateur connecté
create or replace function public.is_mine(c text) returns boolean
language sql stable as
$$ select auth.uid() is not null
      and (c = 'data/users/' || auth.uid()::text or starts_with(c, 'data/users/' || auth.uid()::text || '/')) $$;

-- Création du profil juste après l'inscription : vérifie le code d'invitation
create or replace function public.register(p_username text, p_code text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare r text;
begin
  if auth.uid() is null then raise exception 'non connecté'; end if;
  select role into r from profiles where id = auth.uid();
  if found then return r; end if;
  perform pg_advisory_xact_lock(4242);                    -- deux premiers comptes simultanés : un seul admin
  if not exists (select 1 from profiles where role = 'admin') then
    r := 'admin';
  elsif exists (select 1 from docs where col = 'codes' and id = upper(coalesce(p_code, ''))) then
    r := 'coach';
  else
    raise exception 'code invalide';
  end if;
  insert into profiles (id, username, role, invite)
  values (auth.uid(), lower(p_username), r, upper(nullif(p_code, '')));
  return r;
end $$;

-- Le responsable change le code oublié d'un éducateur
create or replace function public.admin_set_pin(p_username text, p_password text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() then raise exception 'réservé au responsable'; end if;
  if length(p_password) < 8 then raise exception 'code trop court'; end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now()
   where id = (select id from public.profiles where username = lower(p_username));
  if not found then raise exception 'utilisateur inconnu'; end if;
end $$;

revoke execute on function public.register(text, text)       from anon, public;
revoke execute on function public.admin_set_pin(text, text)  from anon, public;
grant  execute on function public.register(text, text)       to authenticated;
grant  execute on function public.admin_set_pin(text, text)  to authenticated;
grant  execute on function public.admin_exists()             to anon, authenticated;
grant  execute on function public.code_exists(text)          to anon, authenticated;

-- ---------- règles d'accès ----------
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists docs_read   on public.docs;
drop policy if exists docs_insert on public.docs;
drop policy if exists docs_update on public.docs;
drop policy if exists docs_delete on public.docs;

-- lecture : son carnet ; ce que le responsable partage ; les codes ; le registre des sessions (le sien, ou tous pour le responsable)
create policy docs_read on public.docs for select to authenticated using (
  public.is_member() and (
    public.is_mine(col)
    or col in ('partage', 'codes')
    or (col = 'sessions' and (id = auth.uid()::text or public.is_admin()))
  ));

-- écriture : son carnet ; sa ligne du registre ; partage et codes réservés au responsable
create policy docs_insert on public.docs for insert to authenticated with check (
  public.is_member() and owner = auth.uid() and (
    public.is_mine(col)
    or (col = 'sessions' and id = auth.uid()::text)
    or (col in ('partage', 'codes') and public.is_admin())
  ));
create policy docs_update on public.docs for update to authenticated
  using (
    public.is_member() and (
      public.is_mine(col)
      or (col = 'sessions' and id = auth.uid()::text)
      or (col in ('partage', 'codes') and public.is_admin())
    ))
  with check (
    owner = auth.uid() and (
      public.is_mine(col)
      or (col = 'sessions' and id = auth.uid()::text)
      or (col in ('partage', 'codes') and public.is_admin())
    ));
create policy docs_delete on public.docs for delete to authenticated using (
  public.is_member() and (
    public.is_mine(col)
    or (col = 'sessions' and id = auth.uid()::text)
    or (col in ('partage', 'codes') and public.is_admin())
  ));

-- Droits sur les tables (les nouveaux projets Supabase ne les donnent plus automatiquement ;
-- les règles RLS ci-dessus limitent ensuite ce que chacun voit et modifie)
grant usage on schema public to anon, authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.docs to authenticated;


-- =====================================================================
--  Contrôle orienté : questionnaires sur le téléphone des joueurs
--  À coller une fois dans Supabase → SQL Editor → New query → Run.
--  Rejouable sans risque (il remplace les fonctions, garde la table).
--
--  Le coach ouvre un « guichet » pour un questionnaire du jour : une clé
--  secrète, valable jusqu'à minuit (heure de Paris). Avec cette clé, un
--  téléphone non connecté peut seulement lire la liste des prénoms (et qui
--  a répondu) et déposer SA réponse. Aucun accès direct aux tables.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.guichets (
  cle     text primary key,
  owner   uuid not null references auth.users(id) on delete cascade,
  q       text not null check (q in ('meteo','rpe','hooper')),
  date    date not null,
  groupe  text not null,
  ctx     text,
  joueurs jsonb not null default '[]'::jsonb,
  expire  timestamptz not null,
  ferme   boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.guichets enable row level security;   -- aucune règle : personne n'y accède directement
revoke all on public.guichets from anon, authenticated, public;

-- id du document du jour (même règle que moId dans l'appli)
create or replace function public.guichet_doc_id(p_date date, p_groupe text) returns text
language sql immutable as
$$ select p_date::text || '_' || regexp_replace(p_groupe, '[^A-Za-z0-9]', '', 'g') $$;

-- réponse « complète » au sens de l'appli (kDone)
create or replace function public.guichet_fait(p_q text, e jsonb) returns boolean
language sql immutable as $$
  select case
    when e is null or jsonb_typeof(e) <> 'object' then false
    when p_q = 'meteo'  then coalesce(e->>'c','') <> ''
    when p_q = 'rpe'    then e ? 'rpe' and jsonb_typeof(e->'rpe') = 'number'
    else (select bool_and(e->>k is not null) from unnest(array['som','fat','jam','str','pret']) k)
  end $$;

-- ---------- coach (connecté) ----------
create or replace function public.guichet_ouvrir(p_q text, p_date date, p_groupe text, p_ctx text, p_joueurs jsonb)
returns text language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare k text;
begin
  if auth.uid() is null or not public.is_member() then raise exception 'réservé aux éducateurs'; end if;
  if p_q not in ('meteo','rpe','hooper') then raise exception 'questionnaire inconnu'; end if;
  if jsonb_typeof(p_joueurs) <> 'array' or jsonb_array_length(p_joueurs) > 80 then raise exception 'liste de joueurs invalide'; end if;
  if p_date is distinct from (now() at time zone 'Europe/Paris')::date then raise exception 'le questionnaire doit être celui du jour'; end if;
  if length(coalesce(p_groupe,'')) not between 1 and 40 then raise exception 'nom de catégorie invalide'; end if;
  update guichets set ferme = true
   where owner = auth.uid() and q = p_q and date = p_date and groupe = p_groupe and not ferme;
  k := encode(extensions.gen_random_bytes(16), 'hex');
  insert into guichets (cle, owner, q, date, groupe, ctx, joueurs, expire)
  values (k, auth.uid(), p_q, p_date, p_groupe,
          case when p_q = 'hooper' then coalesce(nullif(p_ctx,''), 'Match') end,
          (select coalesce(jsonb_agg(jsonb_build_object('id', left(x->>'id',40), 'label', left(x->>'label',40))), '[]'::jsonb)
             from jsonb_array_elements(p_joueurs) x where coalesce(x->>'id','') <> ''),
          ((p_date + 1)::timestamp at time zone 'Europe/Paris'));
  delete from guichets where expire < now() - interval '7 days';   -- ménage
  return k;
end $$;

create or replace function public.guichet_fermer(p_cle text) returns void
language sql security definer set search_path = public, pg_temp as
$$ update guichets set ferme = true where cle = p_cle and owner = auth.uid() $$;

-- écrire ou effacer UNE entrée d'un questionnaire de son propre carnet (la tablette)
create or replace function public.entree_ecrire(p_col text, p_id text, p_joueur text, p_val jsonb)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare cur jsonb;
begin
  if not public.is_member() or not public.is_mine(p_col) then raise exception 'accès refusé'; end if;
  if p_col !~ '/lists/(meteo|rpe|hooper)$' then raise exception 'collection non prise en charge'; end if;
  insert into docs (col, id, owner, data) values (p_col, p_id, auth.uid(), '{}'::jsonb)
    on conflict (col, id) do nothing;
  select data into cur from docs where col = p_col and id = p_id for update;
  if p_val is null or p_val = 'null'::jsonb then
    cur := jsonb_set(cur, '{entries}', coalesce(cur->'entries','{}'::jsonb) - p_joueur);
  else
    cur := jsonb_set(cur, '{entries}', coalesce(cur->'entries','{}'::jsonb) || jsonb_build_object(p_joueur, p_val));
  end if;
  update docs set data = cur, updated_at = now() where col = p_col and id = p_id;
end $$;

-- écrire les réglages d'un questionnaire (date, catégorie, type, durée, contexte) sans jamais toucher aux entrées
create or replace function public.reglages_ecrire(p_col text, p_id text, p_patch jsonb)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_member() or not public.is_mine(p_col) then raise exception 'accès refusé'; end if;
  if p_col !~ '/lists/(meteo|rpe|hooper)$' then raise exception 'collection non prise en charge'; end if;
  if jsonb_typeof(p_patch) <> 'object' then raise exception 'réglages invalides'; end if;
  insert into docs (col, id, owner, data) values (p_col, p_id, auth.uid(), (p_patch - 'entries') || '{"entries":{}}'::jsonb)
  on conflict (col, id) do update set data = docs.data || (excluded.data - 'entries'), updated_at = now();
end $$;

-- ---------- téléphone (sans connexion, avec la clé) ----------
create or replace function public.guichet_infos(p_cle text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare g guichets; e jsonb;
begin
  select * into g from guichets where cle = p_cle and not ferme and expire > now();
  if not found then return null; end if;
  select data->'entries' into e from docs
   where col = 'data/users/' || g.owner || '/lists/' || g.q and id = public.guichet_doc_id(g.date, g.groupe);
  return jsonb_build_object('q', g.q, 'date', g.date, 'groupe', g.groupe, 'ctx', g.ctx, 'joueurs', g.joueurs,
    'faits', (select coalesce(jsonb_agg(j->>'id'), '[]'::jsonb) from jsonb_array_elements(g.joueurs) j
               where public.guichet_fait(g.q, e->(j->>'id'))));
end $$;

create or replace function public.guichet_repondre(p_cle text, p_joueur text, p_rep jsonb) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare g guichets; c text; d text; cur jsonb; v jsonb; k text; n int;
begin
  select * into g from guichets where cle = p_cle and not ferme and expire > now();
  if not found then return 'ferme'; end if;
  if not exists (select 1 from jsonb_array_elements(g.joueurs) j where j->>'id' = p_joueur) then return 'invalide'; end if;
  if p_rep is null or jsonb_typeof(p_rep) <> 'object' or length(p_rep::text) > 400 then return 'invalide'; end if;
  -- forme de la réponse
  if g.q = 'meteo' then
    if coalesce(p_rep->>'c','') not in ('vert','jaune','orange','rouge','noir') then return 'invalide'; end if;
    v := jsonb_build_object('c', p_rep->>'c');
    if p_rep ? 'why' then
      if coalesce(jsonb_typeof(p_rep->'why'),'') <> 'array'
         or exists (select 1 from jsonb_array_elements_text(p_rep->'why') w where w not in ('fatigue','mal','moral','malade','blesse'))
      then return 'invalide'; end if;
      if jsonb_array_length(p_rep->'why') > 0 then v := v || jsonb_build_object('why', p_rep->'why'); end if;
    end if;
  elsif g.q = 'rpe' then
    if coalesce(jsonb_typeof(p_rep->'rpe'),'') <> 'number' or (p_rep->>'rpe') !~ '^(10|[0-9])$' then return 'invalide'; end if;
    v := jsonb_build_object('rpe', (p_rep->>'rpe')::int);
  else
    v := '{}'::jsonb;
    foreach k in array array['som','fat','jam','str','pret'] loop
      if coalesce(jsonb_typeof(p_rep->k),'') <> 'number' or (p_rep->>k) !~ '^[1-5]$' then return 'invalide'; end if;
      v := v || jsonb_build_object(k, (p_rep->>k)::int);
    end loop;
  end if;
  c := 'data/users/' || g.owner || '/lists/' || g.q;
  d := public.guichet_doc_id(g.date, g.groupe);
  insert into docs (col, id, owner, data)
  values (c, d, g.owner, jsonb_strip_nulls(jsonb_build_object('date', g.date, 'groupe', g.groupe, 'ctx', g.ctx, 'entries', '{}'::jsonb)))
  on conflict (col, id) do nothing;
  select data into cur from docs where col = c and id = d for update;   -- deux téléphones en même temps : l'un attend l'autre
  if public.guichet_fait(g.q, cur->'entries'->p_joueur) then return 'deja'; end if;
  if g.q = 'rpe' then v := coalesce(cur->'entries'->p_joueur, '{}'::jsonb) || v; end if;
  cur := jsonb_set(cur, '{entries}', coalesce(cur->'entries','{}'::jsonb) || jsonb_build_object(p_joueur, v));
  update docs set data = cur, updated_at = now() where col = c and id = d;
  return 'ok';
end $$;

revoke execute on function public.guichet_ouvrir(text, date, text, text, jsonb) from public, anon;
revoke execute on function public.guichet_fermer(text)                         from public, anon;
revoke execute on function public.entree_ecrire(text, text, text, jsonb)        from public, anon;
revoke execute on function public.reglages_ecrire(text, text, jsonb)            from public, anon;
grant  execute on function public.reglages_ecrire(text, text, jsonb)            to authenticated;
grant  execute on function public.guichet_ouvrir(text, date, text, text, jsonb) to authenticated;
grant  execute on function public.guichet_fermer(text)                         to authenticated;
grant  execute on function public.entree_ecrire(text, text, text, jsonb)        to authenticated;
grant  execute on function public.guichet_infos(text)                          to anon, authenticated;
grant  execute on function public.guichet_repondre(text, text, jsonb)           to anon, authenticated;
