/* Contrôle orienté : fabrication du diaporama de causerie en PowerPoint (PptxGenJS, dans le navigateur).
   Utilise akSched / akNorm / akMini / akView / AK_FMT / AK_COL d'ardoise.js. Rien n'est envoyé sur Internet.
   Style « Vestiaire » : photo de Limoges éclaircie, marine #0d2a4c, rouge #b8202a, Big Shoulders Display (titres) + Barlow (texte) + Anton (adversaire). */
window.CO_DIAPO = (() => {
  const MAXE = 12, NAV = '0D2A4C', RED = 'B8202A', W = 13.333, H = 7.5, HF = 'Big Shoulders Display', BF = 'Barlow', AF = 'GRAMES';   // titres, texte (Google Fonts) ; nom de l'adversaire en GRAMES, police du coach installée sur son ordinateur, sans accents (choix du 17/12/2026)

  /* ---------- étapes d'un schéma ---------- */
  function etapes(doc) {
    const sc = akSched(doc);
    const K = [];
    for (let k = 1; k <= sc.n; k++) if (sc.legs[k] && sc.legs[k].length) K.push(k);
    const fl = k => (sc.legs[k] || []).filter(l => l.full.length > 1).map(l => {
      const a = l.full[0], z = l.full[l.full.length - 1];
      return { x1: a.x, y1: a.y, x2: z.x, y2: z.y, t: l.m.t === 'passe' || l.m.t === 'tir' ? 'passe' : 'course' };
    });
    const out = [{ pos: { ...sc.st[1] }, fleches: K.length ? fl(K[0]) : [] }];
    K.forEach((k, i) => {
      if (out.length >= MAXE) return;
      out.push({ pos: { ...(sc.st[k + 1] || sc.end) }, fleches: K[i + 1] && out.length < MAXE - 1 ? fl(K[i + 1]) : [] });
    });
    return out;
  }
  function noms(doc) {
    const seen = {}, out = {};
    doc.objs.forEach(o => {
      if (o.k !== 'j' && o.k !== 'ball') return;
      const base = o.k === 'ball' ? '!!ball' : '!!' + o.tm + String(o.n || '').replace(/[^A-Za-z0-9]/g, '');
      seen[base] = (seen[base] || 0) + 1;
      out[o.id] = seen[base] > 1 ? base + '_' + seen[base] : base;
    });
    return out;
  }

  /* ---------- images ---------- */
  const loadImg = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src });
  async function fond(src) {
    const im = await loadImg(src), mk = titre => {
      const c = document.createElement('canvas'); c.width = 1920; c.height = 1080; const g = c.getContext('2d');
      const r = Math.max(1920 / im.width, 1080 / im.height), w = im.width * r, h = im.height * r;
      try { g.filter = 'saturate(.55) brightness(1.08)' } catch (e) {}
      g.drawImage(im, (1920 - w) * .65, (1080 - h) * .5, w, h); g.filter = 'none';
      if (titre) { const gr = g.createLinearGradient(0, 0, 1920, 0); gr.addColorStop(0, 'rgba(232,240,250,.85)'); gr.addColorStop(.45, 'rgba(232,240,250,.55)'); gr.addColorStop(.75, 'rgba(232,240,250,.15)'); gr.addColorStop(1, 'rgba(232,240,250,.1)'); g.fillStyle = gr }
      else g.fillStyle = 'rgba(232,240,250,.62)';
      g.fillRect(0, 0, 1920, 1080); return c.toDataURL('image/jpeg', .86);
    };
    return { titre: mk(true), page: mk(false) };
  }
  async function svgPng(svg, w, h) {
    const im = await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" ')));
    const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  }

  /* ---------- briques de diapo ---------- */
  const bande = s => { s.addShape('rect', { x: 0, y: H - .16, w: W * .7, h: .16, fill: { color: NAV }, line: { type: 'none' } }); s.addShape('rect', { x: W * .7, y: H - .16, w: W * .3, h: .16, fill: { color: RED }, line: { type: 'none' } }) };
  const titre = (s, t, y = .55, size = 54) => s.addText(String(t).toUpperCase(), { x: .75, y, w: W - 1.5, h: 1, fontFace: HF, bold: true, fontSize: size, color: NAV, margin: 0, valign: 'top' });
  const net = t => String(t ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const lignes = t => net(t).split(/\n+/).map(x => x.replace(/^\s*([-•*]|\d+[.)])\s*/, '').trim()).filter(Boolean);
  // taille qui tient dans la boîte (≈ 0,5 em par caractère, interligne 1,25) : PowerPoint ne réduit pas le texte à l'ouverture
  const tient = (txt, w, h, max, min = 14) => { const n = Math.max(1, String(txt).length); for (let f = max; f > min; f -= 2) { const cpl = Math.max(1, Math.floor(w * 72 / (f * .5))), l = Math.ceil(n / cpl); if (l * f * 1.25 / 72 <= h) return f } return min };
  function liste(s, L, x, y, w, hmax) {
    L = L.slice(0, 8); const n = L.length, step = Math.min(1.15, hmax / n), d = Math.min(.62, step * .82);
    L.forEach((t, i) => {
      s.addText(String(i + 1), { shape: 'ellipse', x, y: y + i * step, w: d, h: d, fill: { color: RED }, color: 'FFFFFF', fontFace: HF, bold: true, fontSize: Math.round(d * 44), align: 'center', valign: 'middle', margin: 0 });
      s.addText(t, { x: x + d + .25, y: y + i * step - (step - d) / 2, w: w - d - .25, h: step, fontFace: BF, fontSize: tient(t, w - d - .25, step * .95, n > 5 ? 26 : 32), color: NAV, valign: 'middle', margin: 0 });
    });
  }
  function texte(s, t, x, y, w, h) {
    const L = lignes(t);
    if (L.length > 1) liste(s, L, x, y, w, h);
    else s.addText(L[0] || '', { x, y, w, h, fontFace: BF, fontSize: tient(L[0] || '', w, h, 36), color: NAV, valign: 'top', margin: 0 });
  }

  /* terrain de l'ardoise (image sans joueurs) + repère pour placer les formes */
  async function terrain(doc, box) {
    const d = akNorm(JSON.parse(JSON.stringify(doc)));
    const pitchOnly = { ...d, objs: d.objs.filter(o => o.k !== 'j' && o.k !== 'ball') };
    const V = akView(pitchOnly, 'h'), r = Math.min(box.w / V.w, box.h / V.h), w = V.w * r, h = V.h * r, x = box.x + (box.w - w), y = box.y + (box.h - h) / 2;
    const png = await svgPng(akMini(pitchOnly, 'mini', 'h'), V.w, V.h);
    return { img: { data: png, x, y, w, h }, P: p => { const q = V.S(p); return { x: x + q.x * r, y: y + q.y * r } }, u: r * V.s };
  }
  function pion(s, o, p, nom, k) {
    if (o.k === 'ball') { const d = .24 * k; s.addShape('ellipse', { x: p.x - d / 2, y: p.y - d / 2, w: d, h: d, fill: { color: 'FFFFFF' }, line: { color: '111111', width: 1.5 }, objectName: nom }); return }
    const col = (AK_COL[o.tm] || '#c0221b').replace('#', ''), light = /^(F|E|D)/i.test(col), d = .44 * k;
    // k ≥ 1,1 : pions d'au moins 0,48 po
    s.addText(String(o.n || ''), { shape: 'ellipse', x: p.x - d / 2, y: p.y - d / 2, w: d, h: d, fill: { color: col }, line: { color: light ? NAV : 'FFFFFF', width: 2 }, color: light ? NAV : 'FFFFFF', fontFace: BF, bold: true, fontSize: Math.round(15 * k), align: 'center', valign: 'middle', margin: 0, objectName: nom });
  }
  function fleche(s, a, b, t, nom) {
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.max(.01, Math.abs(b.x - a.x)), h = Math.max(.01, Math.abs(b.y - a.y));
    s.addShape('line', { x, y, w, h, flipH: b.x < a.x, flipV: b.y < a.y, line: { color: t === 'passe' ? 'FFD54A' : 'FFFFFF', width: 3, dashType: t === 'passe' ? 'dash' : 'solid', endArrowType: 'triangle' }, objectName: nom });
  }

  /* ---------- diapos ---------- */
  const nouv = (pptx, d) => { d._n = (d._n || 0) + 1; return pptx.addSlide() };
  // emplacement du logo de l'adversaire (bouclier en pointillés), à remplacer dans PowerPoint : clic droit → Changer l'image
  function logoVide() {
    const c = document.createElement('canvas'); c.width = 480; c.height = 576; const g = c.getContext('2d');
    const sh = (m) => { g.beginPath(); g.moveTo(240, m); g.lineTo(470 - m, 80 + m * .3); g.lineTo(470 - m, 290); g.bezierCurveTo(470 - m, 430, 360, 515, 240, 572 - m); g.bezierCurveTo(120, 515, 10 + m, 430, 10 + m, 290); g.lineTo(10 + m, 80 + m * .3); g.closePath() };
    sh(14); g.fillStyle = 'rgba(255,255,255,.9)'; g.fill(); g.lineWidth = 14; g.strokeStyle = '#b8202a'; g.setLineDash([26, 16]); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#0d2a4c'; g.textAlign = 'center'; g.font = '700 54px Barlow, Arial, sans-serif'; g.fillText('Logo de', 240, 285); g.fillText('l’adversaire', 240, 350);
    return c.toDataURL('image/png');
  }
  // coupe le nom en deux lignes équilibrées (les grosses lettres prennent la place)
  function deuxLignes(t) {
    const w = t.split(/\s+/).filter(Boolean); if (w.length < 2 || t.length <= 14) return [t];
    let best = null; for (let k = 1; k < w.length; k++) { const a = w.slice(0, k).join(' '), b = w.slice(k).join(' '), m = Math.max(a.length, b.length); if (!best || m < best.m) best = { a, b, m } }
    return [best.a, best.b];
  }
  function diapoTitre(pptx, d) {
    const s = nouv(pptx, d); s.background = { data: d.fond.titre };
    s.addText([{ text: d.cat || '', options: { color: RED, bold: true } }, { text: d.comp ? ' · ' + d.comp : '', options: { color: NAV } }], { x: .75, y: .45, w: 6, h: .5, fontFace: BF, fontSize: 20, margin: 0 });
    s.addText([d.date, d.heure, d.lieu].filter(Boolean).join(' · '), { x: 6.5, y: .45, w: W - 7.25, h: .5, fontFace: BF, fontSize: 20, color: NAV, align: 'right', margin: 0 });
    s.addShape('line', { x: .75, y: 1.0, w: W - 1.5, h: 0, line: { color: NAV, width: 4 } });
    // GRAMES n'a pas les lettres accentuées : accents retirés (ÉTOILE → ETOILE), à la demande du coach
    const L = deuxLignes(net(d.adv).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()), n = Math.max(1, ...L.map(x => x.length));
    // largeur prudente (0,6 em par lettre : GRAMES n'est pas mesurable ici) ; le nom tient à gauche, la zone du logo est à droite
    const NW = 8.1, fs = Math.max(40, Math.min(160, Math.floor(NW * 72 / (.6 * n)), Math.floor((H - 2.75) * 72 / (1.2 * L.length)))), lh = fs / 72 * 1.2, h = lh * L.length, y = H - .5 - h;
    s.addText('CONTRE', { x: .8, y: y - .95, w: 5, h: .85, fontFace: HF, bold: true, fontSize: 54, color: RED, margin: 0, valign: 'bottom' });
    s.addText(L.join('\n'), { x: .7, y, w: NW + .3, h, wrap: false, fontFace: AF, fontSize: fs, color: NAV, margin: 0, valign: 'bottom', lineSpacingMultiple: 1.12 });
    // zone du logo : colonne de droite, alignée sur le nom, sans chevaucher les lettres
    const lw = 2.6, lhh = 3.12, ly = Math.max(1.35, Math.min(H - .5 - lhh, y + h / 2 - lhh / 2));
    s.addImage({ data: logoVide(), x: W - .6 - lw, y: ly, w: lw, h: lhh, altText: 'Logo de l’adversaire (à remplacer)', objectName: 'Logo adversaire' });
    bande(s); return s;
  }
  function diapoTexte(pptx, d, t, body) {
    const s = nouv(pptx, d); s.background = { data: d.fond.page }; titre(s, t);
    texte(s, body, .85, 1.85, W - 1.9, H - 2.6); bande(s); return s;
  }
  async function diapoCompo(pptx, d) {
    const s = nouv(pptx, d); s.background = { data: d.fond.page }; titre(s, 'Composition de départ');
    const f = AK_FMT[d.fmt] ? d.fmt : '8', doc = akNew(f, 'full');
    const T = await terrain(doc, { x: 4.2, y: 1.35, w: W - 4.2 - .6, h: H - 1.35 - .5 });
    s.addImage(T.img);
    const L = doc.ter.L, Wd = doc.ter.W, rows = { Gardien: .05, 'Défenseur': .24, Milieu: .43, Attaquant: .62 };   // Polyvalent avec les milieux, comme la causerie
    const by = {}; d.compo.forEach(j => (by[rows[j.poste] ? j.poste : 'Milieu'] = by[rows[j.poste] ? j.poste : 'Milieu'] || []).push(j));
    Object.entries(by).forEach(([po, J]) => J.forEach((j, i) => {
      const p = T.P({ x: L * rows[po] + .6, y: Wd * (i + 1) / (J.length + 1) });
      const ini = String(j.nom).split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
      s.addText(ini, { shape: 'ellipse', x: p.x - .3, y: p.y - .3, w: .6, h: .6, fill: { color: 'FFFFFF' }, line: { color: NAV, width: 2 }, color: NAV, fontFace: HF, bold: true, fontSize: 17, inset: 0, align: 'center', valign: 'middle', margin: 0 });
      s.addText(j.nom, { x: p.x - .9, y: p.y + .29, w: 1.8, h: .32, fontFace: BF, bold: true, fontSize: 13, color: 'FFFFFF', align: 'center', margin: 0 });
    }));
    if (d.remp && d.remp.length) {
      s.addText('REMPLAÇANTS', { x: .85, y: 1.85, w: 3, h: .5, fontFace: HF, bold: true, fontSize: 26, color: RED, margin: 0 });
      s.addText(d.remp.map(net).join('\n'), { x: .85, y: 2.35, w: 3.1, h: H - 3.2, fontFace: BF, fontSize: Math.max(12, Math.min(20, Math.floor((H - 3.2) * 72 / (1.25 * d.remp.length)))), color: NAV, valign: 'top', margin: 0 });
    }
    if (d.sys) s.addText('Système ' + d.sys, { x: .85, y: 1.3, w: 3.2, h: .45, fontFace: BF, fontSize: 20, color: NAV, margin: 0 });
    bande(s); return s;
  }
  async function diapoSchemas(pptx, d, doc, intitule) {
    doc = akNorm(doc); const E = etapes(doc), N = noms(doc), idx = [], suite = d._dern === d._n;
    const T = await terrain(doc, { x: 4.6, y: 1.25, w: W - 4.6 - .55, h: H - 1.25 - .45 });
    const k = Math.max(1.15, Math.min(1.6, 1.9 * T.u / .44));   // pions d'au moins 0,5 po (lisibles de loin), plus gros sur les petits terrains
    for (let e = 0; e < E.length; e++) {
      const s = nouv(pptx, d); s.background = { data: d.fond.page };
      titre(s, intitule, .55, 44);
      s.addText(net(doc.nom), { x: .75, y: 1.35, w: 3.6, h: 1.6, fontFace: HF, bold: true, fontSize: tient(net(doc.nom), 3.6, 1.6, 40, 20), color: NAV, valign: 'top', margin: 0 });
      if (E.length > 1) s.addText(`Étape ${e + 1} / ${E.length}`, { x: .75, y: H - 1.05, w: 3.4, h: .45, fontFace: BF, fontSize: 18, color: RED, bold: true, margin: 0 });
      s.addImage(T.img);
      E[e].fleches.forEach((f, i) => fleche(s, T.P({ x: f.x1, y: f.y1 }), T.P({ x: f.x2, y: f.y2 }), f.t, '!!f' + d._n + '_' + i));
      const vis = akVis(doc);
      doc.objs.forEach(o => { const q = E[e].pos[o.id]; if ((o.k === 'j' || o.k === 'ball') && q && q.x >= -1 && q.x <= vis + 1) pion(s, o, T.P(q), N[o.id], k) });
      bande(s);
      if (e > 0 || suite) idx.push(d._n);
    }
    d._dern = d._n;
    return idx;
  }

  /* ---------- Morphose (PptxGenJS ne sait pas l'écrire) ---------- */
  const MORPH = '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main" Requires="p159"><p:transition spd="slow" p14:dur="1500"><p159:morph option="byObject"/></p:transition></mc:Choice><mc:Fallback><p:transition spd="slow"><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>';
  async function morphose(ab, slides) {
    const z = await JSZip.loadAsync(ab);
    for (const n of slides) {
      const f = 'ppt/slides/slide' + n + '.xml', x = await z.file(f)?.async('string'); if (!x) continue;
      let y = x.replace(/<p:sld\b([^>]*)>/, (m, a) => '<p:sld' + a
        + (/xmlns:mc=/.test(a) ? '' : ' xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"')
        + (/xmlns:p14=/.test(a) ? '' : ' xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main"')
        + (/xmlns:p159=/.test(a) ? '' : ' xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main"')
        + (/mc:Ignorable=/.test(a) ? '' : ' mc:Ignorable="p14 p159"') + '>');
      y = y.replace(/<p:transition\b[^>]*\/>|<p:transition[\s\S]*?<\/p:transition>/g, '');
      y = /<\/p:clrMapOvr>/.test(y) ? y.replace('</p:clrMapOvr>', '</p:clrMapOvr>' + MORPH) : y.replace('</p:sld>', MORPH + '</p:sld>');
      z.file(f, y);
    }
    return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
  }

  /* ---------- le diaporama ---------- */
  async function fabriquer(d) {
    d = { ...d, _n: 0 };
    const pptx = new PptxGenJS(); pptx.layout = 'LAYOUT_WIDE'; pptx.title = 'Causerie ' + (d.cat || '') + ' contre ' + (d.adv || '');
    const t = d.textes || {}, sch = (p) => (d.schemas || []).filter(x => x.place === p && x.doc);
    const morph = [];
    const add = async (p, label) => { for (const x of sch(p)) morph.push(...await diapoSchemas(pptx, d, x.doc, label)) };
    diapoTitre(pptx, d);
    if (d.compo && d.compo.length) await diapoCompo(pptx, d);
    if (lignes(t.obj).length) diapoTexte(pptx, d, 'Objectifs du match', t.obj);
    if (lignes(t.att).length) diapoTexte(pptx, d, 'Avec le ballon', t.att);
    await add('att', 'Avec le ballon');
    if (lignes(t.def).length) diapoTexte(pptx, d, 'Sans le ballon', t.def);
    await add('def', 'Sans le ballon');
    if (lignes(t.adv).length) diapoTexte(pptx, d, 'Sur l’adversaire', t.adv);
    if (lignes(t.mot).length) diapoTexte(pptx, d, 'Mot de la fin', t.mot);
    await add('fin', 'Situation');
    const ab = await pptx.write({ outputType: 'arraybuffer' });
    return morphose(ab, morph);
  }

  return { etapes, noms, fond, fabriquer, morphose };
})();
