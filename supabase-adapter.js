/* Contrôle orienté : branchement sur Supabase pour la version hébergée sur GitHub Pages.
   L'appli (index.html) parle à une petite base « façon Firestore » : collection(chemin).doc(id).get/set/delete
   et collection(chemin).onSnapshot. Ce fichier fournit la même interface au-dessus d'une table Supabase « docs »
   (une ligne par document : col = chemin de la collection, id, data en JSON), et gère la connexion
   par nom d'utilisateur + code personnel. */
(() => {
  const C = window.CO_CONFIG || {};
  const configured = !!(C.url && C.anonKey && !/VOTRE/.test(C.url + C.anonKey));
  const DOMAIN = C.emailDomain || 'example.com';
  const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
  let clientP = null;
  const OPTS = { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'co-sb-auth' } };
  // bibliothèque livrée avec le site (supabase.js) ; sinon chargée depuis jsDelivr
  const sb = () => clientP || (clientP = (window.supabase?.createClient ? Promise.resolve(window.supabase) : import(LIB))
    .then(m => m.createClient(C.url, C.anonKey, OPTS)));
  const email = u => u + '@' + DOMAIN;
  const pass = (u, pin) => 'CO-' + pin + '-' + u;     // Supabase demande au moins 6 caractères
  const fail = e => { const x = new Error(e?.message || 'erreur'); x.code = e?.code || e?.status || 'erreur'; return x };
  const offlineMsg = e => /fetch|network|failed/i.test(e?.message || '') ? 'Connexion impossible : vérifie ta connexion internet.' : null;

  let uid = null, profile = null;
  async function refreshUser() {
    const s = await sb();
    const { data } = await s.auth.getSession();
    uid = data.session?.user?.id || null;
    profile = null;
    if (uid) {
      const r = await s.from('profiles').select('username,role,invite').eq('id', uid).maybeSingle();
      if (r.error) throw fail(r.error);
      profile = r.data;
      if (!profile) uid = null;           // compte sans profil (inscription inachevée) : traité comme déconnecté
    }
    return uid;
  }

  /* ---------- base façon Firestore ---------- */
  const subs = new Map();                 // chemin de collection -> Set({cb, err})
  const snap = rows => ({ docs: rows.map(r => ({ id: r.id, data: () => r.data })), metadata: { fromCache: false } });
  async function refresh(cols) {
    cols = (cols || [...subs.keys()]).filter(c => subs.has(c));
    if (!cols.length || !uid) return;
    try {
      const s = await sb();
      const { data, error } = await s.from('docs').select('col,id,data').in('col', cols);
      if (error) throw fail(error);
      for (const c of cols) { const sn = snap(data.filter(r => r.col === c)); subs.get(c)?.forEach(o => o.cb(sn)) }
    } catch (e) { cols.forEach(c => subs.get(c)?.forEach(o => o.err && o.err(e))) }
  }
  const collection = col => ({
    doc: id => ({
      async get() {
        const s = await sb();
        const { data, error } = await s.from('docs').select('data').eq('col', col).eq('id', id).maybeSingle();
        if (error) throw fail(error);
        return { id, exists: !!data, data: () => data?.data };
      },
      async set(obj) {
        const s = await sb();
        const { error } = await s.from('docs').upsert({ col, id, data: obj, owner: uid, updated_at: new Date().toISOString() });
        if (error) throw fail(error);
        refresh([col]);
      },
      async delete() {
        const s = await sb();
        const { error } = await s.from('docs').delete().eq('col', col).eq('id', id);
        if (error) throw fail(error);
        refresh([col]);
      }
    }),
    onSnapshot(cb, err) {
      const o = { cb, err };
      if (!subs.has(col)) subs.set(col, new Set());
      subs.get(col).add(o);
      refresh([col]);
      return () => subs.get(col)?.delete(o);
    }
  });
  // synchronisation entre appareils : relecture au retour sur l'onglet et toutes les 45 s
  setInterval(() => { if (!document.hidden) refresh() }, 45000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh() });
  addEventListener('focus', () => refresh());

  window.claude = {
    async use(name) {
      if (!configured) return null;
      if (name === 'db') { await refreshUser().catch(() => null); return { collection } }
      if (name === 'user') { await refreshUser().catch(() => null); return { id: async () => uid, isOwner: async () => profile?.role === 'admin' } }
      return null;                         // pas d'appli de bureau en dehors de claude.ai
    }
  };

  window.CO_EXT = {
    configured,
    username: () => profile?.username || '',
    invite: () => profile?.invite || '',
    async adminExists() {
      try { const s = await sb(); const { data, error } = await s.rpc('admin_exists'); if (error) throw error; return !!data }
      catch (e) { console.error('admin_exists', e); return null }   // null : base injoignable
    },
    async codeExists(c) {
      try { const s = await sb(); const { data, error } = await s.rpc('code_exists', { c }); return !error && !!data } catch (e) { return false }
    },
    async login(u, pin) {
      try {
        const s = await sb();
        const { error } = await s.auth.signInWithPassword({ email: email(u), password: pass(u, pin) });
        if (error) return { ok: false, msg: offlineMsg(error) || 'Nom d’utilisateur ou code incorrect.' };
        await refreshUser();
        if (!uid) { await s.auth.signOut(); return { ok: false, msg: 'Ce compte n’est pas activé : il lui manque un code d’invitation valide.' } }
        return { ok: true };
      } catch (e) { return { ok: false, msg: offlineMsg(e) || 'Connexion impossible (' + (e.message || 'erreur') + ')' } }
    },
    async signup(u, pin, code) {
      try {
        const s = await sb();
        const { data, error } = await s.auth.signUp({ email: email(u), password: pass(u, pin) });
        if (error) return { ok: false, msg: /registered|exists/i.test(error.message) ? 'Ce nom d’utilisateur est déjà pris.' : offlineMsg(error) || 'Création impossible (' + error.message + ')' };
        if (!data.session) return { ok: false, msg: 'Le serveur attend une confirmation par e-mail : dans Supabase, désactive « Confirm email » (voir le guide LISEZMOI).' };
        const r = await s.rpc('register', { p_username: u, p_code: code || '' });
        if (r.error) {
          await s.auth.signOut();
          return { ok: false, msg: /code/i.test(r.error.message) ? 'Ce code d’invitation n’existe pas ou a été supprimé.' : /duplicate|unique/i.test(r.error.message) ? 'Ce nom d’utilisateur est déjà pris.' : 'Création impossible (' + r.error.message + ')' };
        }
        await refreshUser();
        return uid ? { ok: true } : { ok: false, msg: 'Création impossible : profil introuvable.' };
      } catch (e) { return { ok: false, msg: offlineMsg(e) || 'Création impossible (' + (e.message || 'erreur') + ')' } }
    },
    async logout() { try { const s = await sb(); await s.auth.signOut() } catch (e) {} uid = null; profile = null },
    async adminSetPin(u, pin) {
      const s = await sb();
      const { error } = await s.rpc('admin_set_pin', { p_username: u, p_password: pass(u, pin) });
      if (error) throw fail(error);
    },
    /* questionnaires sur le téléphone des joueurs (guichet.sql) */
    async guichetOuvrir({ q, date, groupe, ctx, joueurs }) {
      try { const s = await sb(); const { data, error } = await s.rpc('guichet_ouvrir', { p_q: q, p_date: date, p_groupe: groupe, p_ctx: ctx || null, p_joueurs: joueurs }); if (error) throw error; return data || null }
      catch (e) { console.error('guichet_ouvrir', e); return null }
    },
    async guichetFermer(cle) { try { const s = await sb(); await s.rpc('guichet_fermer', { p_cle: cle }) } catch (e) { console.error('guichet_fermer', e) } },
    async guichetInfos(cle) {        // sans connexion ; null = fermé ou inconnu ; undefined = réseau
      try { const s = await sb(); const { data, error } = await s.rpc('guichet_infos', { p_cle: cle }); if (error) throw error; return data || null }
      catch (e) { console.error('guichet_infos', e); return undefined }
    },
    async guichetRepondre(cle, joueur, rep) {   // 'ok' | 'ferme' | 'deja' | 'invalide' | 'reseau'
      try { const s = await sb(); const { data, error } = await s.rpc('guichet_repondre', { p_cle: cle, p_joueur: joueur, p_rep: rep }); if (error) throw error; return data || 'reseau' }
      catch (e) { console.error('guichet_repondre', e); return 'reseau' }
    },
    async entreeEcrire(col, id, joueur, val) {  // une seule entrée d'un questionnaire de son carnet
      try { const s = await sb(); const { error } = await s.rpc('entree_ecrire', { p_col: col, p_id: id, p_joueur: joueur, p_val: val ?? null }); if (error) throw error; refresh([col]); return true }
      catch (e) { if (e?.code === 'PGRST202' || /could not find the function|does not exist/i.test(e?.message || '')) window.CO_EXT.noGuichet = true; console.error('entree_ecrire', e); return false }
    },
    async reglagesEcrire(col, id, patch) {      // réglages d'un questionnaire, sans toucher aux entrées
      try { const s = await sb(); const { error } = await s.rpc('reglages_ecrire', { p_col: col, p_id: id, p_patch: patch }); if (error) throw error; refresh([col]); return true }
      catch (e) { if (e?.code === 'PGRST202' || /could not find the function|does not exist/i.test(e?.message || '')) window.CO_EXT.noGuichet = true; console.error('reglages_ecrire', e); return false }
    },
    uid: () => uid
  };
})();
