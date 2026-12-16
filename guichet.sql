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
