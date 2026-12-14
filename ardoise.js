/* Contrôle orienté · ARDOISE TACTIQUE
   Moteur (géométrie en mètres, rendu SVG, séquences animées) + interface.
   Chargé AVANT le script principal : ce fichier ne fait que déclarer des fonctions.
   Le script principal appelle initArdoise() une fois ses propres constantes créées
   ($, $$, esc, S, save, toast, uid, shareBtn…), utilisées ici au moment de l'appel. */
'use strict';

/* Ce que l'appli fournit (son script est enfermé dans un bloc) : voir initArdoise(ctx) */
let CO={S:{joueurs:[],matchs:[],tactiques:[],exos:[]},save:async()=>false,toast:()=>{},uid:()=>akId(),shareBtn:()=>'',fmtD:s=>s,byPos:()=>0};

/* ================= DONNÉES DE BASE ================= */
const AK_FMT={
  '11':{lab:'Foot à 11',L:105,W:68,pa:[40.32,16.5],ga:[18.32,5.5],spot:11,cc:9.15,goal:7.32,gk:true,forms:['1-4-3-3','1-4-2-3-1','1-4-4-2','1-3-5-2','1-3-4-3','1-4-5-1','1-5-3-2']},
  '8':{lab:'Foot à 8',L:65,W:45,pa:[26,13],ga:null,spot:0,cc:0,goal:6,gk:true,lines:'8',forms:['1-3-3-1','1-2-3-2','1-3-2-2','1-2-4-1']},
  '5':{lab:'Foot à 5',L:35,W:25,pa:null,ga:null,spot:0,cc:0,goal:4,gk:true,prot:8,lines:'mini',forms:['1-2-1-1','1-1-2-1','1-2-2']},
  '4':{lab:'Foot à 4',L:25,W:20,pa:null,ga:null,spot:0,cc:0,goal:3,gk:false,prot:7,lines:'mini',forms:['2-2','1-2-1','3-1']},
  'libre':{lab:'Surface libre',L:30,W:20,free:true,forms:[]}
};
const AK_VUES={full:'Entier',half:'Demi',quart:'Quart'};
const AK_TEAMS={A:'Mon équipe',B:'Adversaire',C:'Équipe 3',D:'Équipe 4',J:'Joker',GA:'Gardien (mon équipe)',GB:'Gardien adverse'};
const AK_COL={A:'#c0221b',B:'#f1f3f6',C:'#2f7bea',D:'#f2b705',J:'#ff6a13',GA:'#0b3a73',GB:'#f0c24b'};
const AK_EQ={plot:['Plot','#ff8a00'],coupelle:['Coupelle','#ffd000'],piquet:['Piquet','#ff3b3b'],mannequin:['Mannequin','#f2b705'],
  minibut:['Mini-but','#ffffff'],but:['But','#ffffff'],echelle:['Échelle','#ffd000'],cerceau:['Cerceau','#ff3b8b'],haie:['Haie','#ff8a00']};
const AK_TR={course:'Course',conduite:'Conduite',passe:'Passe',tir:'Tir'};
const AK_TRC={course:'#ffffff',conduite:'#ffffff',passe:'#ffe14d',tir:'#ff6b6b'};
const AK_SPEED={course:6.5,conduite:4.5,passe:14,tir:24};
const AK_TYPES={tactique:'Tactique',exercice:'Exercice',seance:'Plan de séance'};
const AK_KINDS=['j','ball','zone','txt','fl',...Object.keys(AK_EQ)];
const AK_SWATCH=['#ffffff','#ffd000','#ff8a00','#ff3b3b','#ff3b8b','#2f7bea','#17a85a','#9b6cf0','#111827'];

/* ================= OUTILS ================= */
const akNum=(v,d=0)=>{v=+v;return Number.isFinite(v)?v:d};
const akR=v=>Math.round(v*100)/100;
const akStr=(v,n)=>String(v??'').slice(0,n);
const akHex=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:null;
const akId=()=>'o'+Date.now().toString(36).slice(-4)+Math.random().toString(36).slice(2,6);
const akLum=hex=>{const n=parseInt(hex.slice(1),16),c=[n>>16&255,n>>8&255,n&255].map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*c[0]+.7152*c[1]+.0722*c[2]};
const akInk=hex=>akLum(akHex(hex)||'#000000')>.45?'#0b1b33':'#ffffff';
const akE=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const akFm=v=>String(Math.round(v*2)/2).replace('.',',');
const akDist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

function akNew(f,vue){f=AK_FMT[f]?f:'11';const F=AK_FMT[f];return{v:2,nom:'',dossier:'',type:'tactique',ter:{f,vue:F.free?'full':(vue||'full'),L:F.L,W:F.W},objs:[],nseq:1,cols:{...AK_COL}}}

/* Remet un schéma en forme (nouveau format), quel que soit son âge ou sa provenance */
function akNorm(src){
  if(!src||typeof src!=='object')return akNew();
  if(src.v!==2&&(Array.isArray(src.items)||Array.isArray(src.arrows)))return akFromV1(src);
  if(src.v!==2&&Array.isArray(src.players))return akFromOld(src);
  const f=AK_FMT[src.ter?.f]?src.ter.f:'11',F=AK_FMT[f];
  const L=F.free?Math.min(120,Math.max(5,akNum(src.ter?.L,F.L))):F.L,W=F.free?Math.min(90,Math.max(5,akNum(src.ter?.W,F.W))):F.W;
  const d={v:2,nom:akStr(src.nom,80),dossier:akStr(src.dossier,60),type:AK_TYPES[src.type]?src.type:'tactique',
    ter:{f,vue:F.free?'full':(AK_VUES[src.ter?.vue]?src.ter.vue:'full'),L,W},objs:[],nseq:Math.min(30,Math.max(1,Math.round(akNum(src.nseq,1)))),cols:{...AK_COL}};
  for(const k in AK_COL){const c=akHex(src.cols?.[k]);if(c)d.cols[k]=c}
  const seen=new Set();
  (Array.isArray(src.objs)?src.objs:[]).slice(0,400).forEach(o=>{
    if(!o||!AK_KINDS.includes(o.k))return;
    let id=akStr(o.id,24)||akId();if(seen.has(id))id=akId();seen.add(id);
    const n={id,k:o.k,x:akR(akNum(o.x)),y:akR(akNum(o.y))};
    if(o.k==='j'){n.tm=AK_TEAMS[o.tm]?o.tm:'A';n.n=akStr(o.n,3);if(o.lab)n.lab=akStr(o.lab,24);if(o.jid)n.jid=akStr(o.jid,40)}
    if(o.k==='zone'){n.w=akR(Math.max(1,akNum(o.w,10)));n.h=akR(Math.max(1,akNum(o.h,8)));if(o.lab)n.lab=akStr(o.lab,40);if(o.dash===false)n.dash=false}
    if(o.k==='txt'){n.txt=akStr(o.txt,80)||'Texte';n.sz=Math.min(48,Math.max(12,akNum(o.sz,22)))}
    if(o.k==='fl'){n.t=AK_TR[o.t]?o.t:'course';n.x2=akR(akNum(o.x2,n.x+8));n.y2=akR(akNum(o.y2,n.y))}
    if(AK_EQ[o.k]||o.k==='zone'||o.k==='txt'||o.k==='fl'){const c=akHex(o.c);if(c)n.c=c}
    if(AK_EQ[o.k]){n.r=akNum(o.r)%360;if(o.w)n.w=akR(Math.min(40,Math.max(.5,akNum(o.w))))}
    if(o.k==='j'||o.k==='ball'){
      n.mv=[];(Array.isArray(o.mv)?o.mv:[]).forEach(m=>{
        const path=(Array.isArray(m?.path)?m.path:[]).slice(0,40).map(p=>({x:akR(akNum(p?.x)),y:akR(akNum(p?.y))}));
        if(!path.length)return;const seq=Math.max(1,Math.round(akNum(m.seq,1)));if(n.mv.some(x=>x.seq===seq))return;
        const b=Array.isArray(m.bends)?m.bends:[];
        n.mv.push({seq,path,bends:path.map((_,i)=>b[i]&&Number.isFinite(+b[i].x)&&Number.isFinite(+b[i].y)?{x:akR(+b[i].x),y:akR(+b[i].y)}:null),
          t:AK_TR[m.t]?m.t:(o.k==='ball'?'passe':'course'),d:Math.max(0,akR(akNum(m.d))),dur:Math.min(30,Math.max(.2,akR(akNum(m.dur,2))))});
        d.nseq=Math.max(d.nseq,seq);
      });
    }
    d.objs.push(n);
  });
  return d;
}
/* Anciens schémas de Contrôle orienté (pions + flèches en pixels sur 1050 × 680) */
function akFromV1(s){
  const d=akNew('11',s.half?'half':'full');d.nom=akStr(s.nom,80);d.cols.A='#1f5fd6';d.cols.B='#ff6a13';
  const X=px=>(px-25)/1000*105,Y=py=>(py-25)/630*68,mx=x=>s.half?105-x:x,my=y=>s.half?68-y:y;
  (s.items||[]).forEach(o=>{const x=mx(X(+o.x||0)),y=my(Y(+o.y||0));
    if(o.t==='ball')d.objs.push({id:akId(),k:'ball',x,y,mv:[]});
    else if(o.t==='cone')d.objs.push({id:akId(),k:'plot',x,y,r:0});
    else d.objs.push({id:akId(),k:'j',tm:o.t==='b'?'B':'A',n:akStr(o.n,3),x,y,mv:[]})});
  (s.arrows||[]).forEach(a=>d.objs.push({id:akId(),k:'fl',t:a.t==='pass'?'passe':'course',x:mx(X(+a.x1)),y:my(Y(+a.y1)),x2:mx(X(+a.x2)),y2:my(Y(+a.y2))}));
  return akNorm(d);
}
/* Schémas exportés de l'ancienne « Ardoise tactique » (fichier .json) */
function akFromOld(s){
  const fm=s.format==='8'?'8':'11',vue=s.view==='full'?'full':'half',F=AK_FMT[fm],len=F.L/2,wid=F.W;
  const W0=640,M0=10,sc=(W0-2*M0)/wid,H=vue==='full'?Math.round(2*M0+2*len*sc):(fm==='11'?500:Math.round(2*M0+len*sc));
  const sy=(H-2*M0)/(vue==='full'?2*len:len);
  const P=p=>({x:akR(((H-M0)-akNum(p.y))/sy),y:akR(wid/2+(akNum(p.x)-W0/2)/sc)});
  const V=o=>o&&Number.isFinite(+o.x)?{x:akR(-akNum(o.y)/sy),y:akR(akNum(o.x)/sc)}:null;
  const d=akNew(fm,vue);d.nom=akStr(s.name,80);
  const C=s.colors||{};[['def','A'],['att','B'],['gk','GA'],['gka','GB']].forEach(([a,b])=>{const c=akHex(C[a]?.jersey||C[a]);if(c)d.cols[b]=c});
  const mv=(raw,ball)=>{let ms=Array.isArray(raw.moves)?raw.moves:(Array.isArray(raw.path)&&raw.path.length?[{seq:1,path:raw.path,bends:raw.bends,startDelay:raw.startDelay,duration:raw.duration}]:[]);
    return ms.filter(m=>m.path?.length).map(m=>({seq:m.seq||1,path:m.path.map(P),bends:(m.path||[]).map((_,i)=>V(m.bends?.[i])),t:ball?'passe':'course',d:akNum(m.startDelay),dur:akNum(m.duration,2)}))};
  const tm={def:'A',att:'B',gk:'GA',gka:'GB'};
  (s.players||[]).forEach(p=>{const q=P({x:p.homeX??p.x,y:p.homeY??p.y});d.objs.push({id:akId(),k:'j',tm:tm[p.team]||'B',n:akStr(p.num,3),x:q.x,y:q.y,mv:mv(p,false)})});
  if(s.ball){const q=P({x:s.ball.homeX??s.ball.x,y:s.ball.homeY??s.ball.y});d.objs.push({id:akId(),k:'ball',x:q.x,y:q.y,mv:mv(s.ball,true)})}
  return akNorm(d);
}
/* Copie sans lien avec l'effectif (mineurs) : pour partager ou joindre à un exercice partagé */
function akClean(doc){const d=akNorm(doc);d.objs.forEach(o=>{delete o.jid});return d}

/* ================= GÉOMÉTRIE ================= */
function akVis(doc){const t=doc.ter;return t.vue==='half'?t.L/2:t.vue==='quart'?t.L/4:t.L}
function akView(doc,orient){
  const vis=akVis(doc),W=doc.ter.W,pad=Math.max(1.6,Math.min(4,Math.max(vis,W)*.04));
  const h=orient!=='v',sx=h?vis+2*pad:W+2*pad,sy=h?W+2*pad:vis+2*pad,s=1000/Math.max(sx,sy);
  return{s,w:Math.round(sx*s),h:Math.round(sy*s),pad,vis,W,L:doc.ter.L,o:h?'h':'v',
    S:p=>h?{x:(p.x+pad)*s,y:(p.y+pad)*s}:{x:(p.y+pad)*s,y:(vis-p.x+pad)*s},
    M:q=>h?{x:q.x/s-pad,y:q.y/s-pad}:{x:vis-(q.y/s-pad),y:q.x/s-pad},
    A:a=>h?a:a-90};
}
const akSpan=[0,0,.45,.66,.8,.88,.9];
function akSpots(doc,form,side){
  const F=AK_FMT[doc.ter.f],L=doc.ter.L,W=doc.ter.W,half=doc.ter.vue!=='full';
  const parts=String(form).split('-').map(Number).filter(n=>n>0);const lines=F.gk?parts.slice(1):parts;const out=[];
  if(side==='A'){
    if(F.gk)out.push({x:L*.04+.3,y:W/2,gk:true});
    const a=half?.12:.16,b=half?.38:.44;
    lines.forEach((n,i)=>{const x=lines.length<2?(a+b)/2:a+(b-a)*i/(lines.length-1);for(let j=0;j<n;j++)out.push({x:L*x,y:W*(.5+(n<2?0:(j/(n-1)-.5)*(akSpan[n]??.9)))})});
  }else{
    if(!half&&F.gk)out.push({x:L-(L*.04+.3),y:W/2,gk:true});
    const a=half?.46:.84,b=half?.16:.56;
    lines.forEach((n,i)=>{const x=lines.length<2?(a+b)/2:a+(b-a)*i/(lines.length-1);for(let j=0;j<n;j++)out.push({x:L*x,y:W*(.5-(n<2?0:(j/(n-1)-.5)*(akSpan[n]??.9)))})});
  }
  return out.map(p=>({...p,x:akR(p.x),y:akR(p.y)}));
}

/* ================= TRAJECTOIRES & CHRONOLOGIE ================= */
function akCtrl(a,b,o){return{x:(a.x+b.x)/2+2*o.x,y:(a.y+b.y)/2+2*o.y}}
function akSample(full,bends){
  const out=[full[0]];
  for(let i=0;i<full.length-1;i++){const a=full[i],b=full[i+1],o=bends?.[i];
    if(o){const c=akCtrl(a,b,o);for(let k=1;k<=16;k++){const t=k/16,u=1-t;out.push({x:u*u*a.x+2*u*t*c.x+t*t*b.x,y:u*u*a.y+2*u*t*c.y+t*t*b.y})}}
    else out.push(b)}
  const cum=[0];for(let i=1;i<out.length;i++)cum.push(cum[i-1]+akDist(out[i-1],out[i]));
  return{pts:out,cum,len:cum[cum.length-1]};
}
function akAlong(sm,f){
  if(sm.len<=0||f<=0)return sm.pts[0];if(f>=1)return sm.pts[sm.pts.length-1];
  const d=f*sm.len;let i=1;while(i<sm.cum.length-1&&sm.cum[i]<d)i++;
  const a=sm.pts[i-1],b=sm.pts[i],seg=sm.cum[i]-sm.cum[i-1]||1,t=(d-sm.cum[i-1])/seg;return{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
}
const akEase=t=>t<.5?2*t*t:1-(-2*t+2)**2/2;
/* Calcule, séquence par séquence, la position de départ de chaque pion et les tracés.
   Le ballon suit le joueur qui part en conduite à moins de 2,5 m de lui. */
function akSched(doc){
  const ents=doc.objs.filter(o=>o.k==='j'||o.k==='ball'),n=Math.max(1,doc.nseq||1);
  const T=[0,0],st=[],legs=[],fol=[];let cur={};ents.forEach(o=>cur[o.id]={x:o.x,y:o.y});
  for(let k=1;k<=n;k++){
    st[k]={...cur};legs[k]=[];fol[k]=[];let dk=0;const nx={...cur};
    ents.forEach(o=>{const m=(o.mv||[]).find(m=>m.seq===k);if(!m||!m.path.length)return;
      const full=[st[k][o.id],...m.path],sm=akSample(full,m.bends);legs[k].push({o,m,s:m.d,e:m.d+m.dur,full,sm});dk=Math.max(dk,m.d+m.dur);nx[o.id]=m.path[m.path.length-1]});
    legs[k].filter(l=>l.o.k==='j'&&l.m.t==='conduite').forEach(l=>{
      const p0=st[k][l.o.id];const b=ents.filter(o=>o.k==='ball').map(o=>({o,d:akDist(st[k][o.id],p0)})).filter(x=>x.d<=2.5).sort((a,b)=>a.d-b.d)[0];if(!b)return;
      let off={x:st[k][b.o.id].x-p0.x,y:st[k][b.o.id].y-p0.y};const dl=Math.hypot(off.x,off.y);if(dl>1.1)off={x:off.x/dl*1.1,y:off.y/dl*1.1};
      fol[k].push({b:b.o,l,off});const own=legs[k].find(x=>x.o===b.o);if(!own||own.e<=l.e){const e=l.m.path[l.m.path.length-1];nx[b.o.id]={x:e.x+off.x,y:e.y+off.y}}});
    cur=nx;T[k+1]=T[k]+dk;
  }
  return{n,T,st,legs,fol,end:cur,total:T[n+1]};
}
function akPosAt(doc,sc,t){
  const n=sc.n;if(t>=sc.total)return sc.end;let k=1;while(k<n&&t>=sc.T[k+1])k++;
  const tau=t-sc.T[k],pos={...sc.st[k]},at=l=>l.e<=l.s?l.full[l.full.length-1]:akAlong(l.sm,akEase(Math.min(1,Math.max(0,(tau-l.s)/(l.e-l.s)))));
  sc.legs[k].forEach(l=>{if(l.o.k==='j'&&tau>=l.s)pos[l.o.id]=at(l)});
  doc.objs.filter(o=>o.k==='ball').forEach(b=>{
    const own=sc.legs[k].find(l=>l.o===b),fs=sc.fol[k].filter(f=>f.b===b);
    const act=fs.find(f=>tau>=f.l.s&&tau<=f.l.e);
    if(own&&tau>=own.s&&tau<=own.e){pos[b.id]=at(own);return}
    if(act){const p=pos[act.l.o.id];pos[b.id]={x:p.x+act.off.x,y:p.y+act.off.y};return}
    let best=null;if(own&&tau>own.e)best={e:own.e,p:own.full[own.full.length-1]};
    fs.forEach(f=>{if(tau>f.l.e&&(!best||f.l.e>=best.e)){const e=f.l.m.path[f.l.m.path.length-1];best={e:f.l.e,p:{x:e.x+f.off.x,y:e.y+f.off.y}}}});
    if(best)pos[b.id]=best.p;
  });
  return pos;
}

/* ================= RENDU SVG ================= */
let akClipN=0;
function akPitch(doc,V){
  const F=AK_FMT[doc.ter.f],L=V.L,W=V.W,S=V.S,cid='akc'+(++akClipN);
  const R=(x1,y1,x2,y2)=>{const a=S({x:x1,y:y1}),b=S({x:x2,y:y2});return{x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(b.x-a.x),h:Math.abs(b.y-a.y)}};
  const rect=(r,at)=>`<rect x="${r.x.toFixed(1)}" y="${r.y.toFixed(1)}" width="${r.w.toFixed(1)}" height="${r.h.toFixed(1)}" ${at}/>`;
  const pl=pts=>`<polyline points="${pts.map(p=>{const q=S(p);return q.x.toFixed(1)+','+q.y.toFixed(1)}).join(' ')}"/>`;
  const arc=(c,r,a0,a1,keep)=>{const pts=[];for(let i=0;i<=48;i++){const a=a0+(a1-a0)*i/48,p={x:c.x+r*Math.cos(a),y:c.y+r*Math.sin(a)};if(!keep||keep(p))pts.push(p)}return pts.length>1?pl(pts):''};
  let g=`<rect width="${V.w}" height="${V.h}" fill="#0f6a3a"/>`;
  const st=Math.max(2,V.vis/12);for(let x=0,i=0;x<V.vis;x+=st,i++)if(i%2)g+=rect(R(x,-V.pad,Math.min(V.vis,x+st),W+V.pad),'fill="#12753f"');
  /* lignes : foot à 4 et 5 = touche, point central, zone protégée en pointillés ;
     foot à 8 = touche, ligne médiane, surface de réparation (sans arc) et surface des 6 m ; foot à 11 = toutes les lignes */
  let m='',dash='';
  m+=rect(R(0,0,F.free?V.vis:L,W),'');
  if(!F.free){
    const full=F.lines!=='mini'&&F.lines!=='8';
    if(F.lines!=='mini')m+=pl([{x:L/2,y:0},{x:L/2,y:W}]);
    if(full)m+=arc({x:L/2,y:W/2},F.cc,0,2*Math.PI);
    if(F.prot)[F.prot,L-F.prot].forEach(x=>dash+=pl([{x,y:0},{x,y:W}]));
    [0,L].forEach(gx=>{const dir=gx?-1:1;
      if(F.pa){m+=rect(R(gx,(W-F.pa[0])/2,gx+dir*F.pa[1],(W+F.pa[0])/2),'');if(full)m+=arc({x:gx+dir*F.spot,y:W/2},F.cc,0,2*Math.PI,p=>dir>0?p.x>gx+F.pa[1]:p.x<gx-F.pa[1])}
      if(F.ga)m+=rect(R(gx,(W-F.ga[0])/2,gx+dir*F.ga[1],(W+F.ga[0])/2),'');
      if(full||F.lines==='8')[0,W].forEach(cy=>m+=arc({x:gx,y:cy},1,0,2*Math.PI,p=>p.x*dir>=gx*dir-.01&&(cy?p.y<=W:p.y>=0)));
      const gd=Math.max(1.2,F.goal*.18);m+=rect(R(gx,(W-F.goal)/2,gx-dir*gd,(W+F.goal)/2),'stroke-width="3"');
    });
  }
  let dots='';
  if(!F.free){const c=S({x:L/2,y:W/2});dots+=`<circle cx="${c.x}" cy="${c.y}" r="4"/>`}
  if(!F.free&&F.spot&&F.lines!=='mini'&&F.lines!=='8')[F.spot,L-F.spot].forEach(x=>{const p=S({x,y:W/2});dots+=`<circle cx="${p.x}" cy="${p.y}" r="3.5"/>`});
  const vr=R(0,-V.pad,V.vis,W+V.pad),cut=doc.ter.vue!=='full'&&!F.free;
  const clip=`<clipPath id="${cid}">${rect(cut?R(-V.pad,-V.pad,V.vis+.05,W+V.pad):R(-V.pad,-V.pad,V.vis+V.pad,W+V.pad),'')}</clipPath>`;
  let edge='';if(cut){edge=`<g stroke="rgba(255,255,255,.75)" stroke-width="2.5" stroke-dasharray="10 8" fill="none">${pl([{x:V.vis,y:0},{x:V.vis,y:W}])}</g>`}
  return`<defs>${clip}</defs>${g}<g clip-path="url(#${cid})"><g fill="none" stroke="rgba(255,255,255,.88)" stroke-width="2.5" stroke-linejoin="round">${m}</g>${dash?`<g fill="none" stroke="rgba(255,255,255,.8)" stroke-width="2.5" stroke-dasharray="9 7">${dash}</g>`:''}<g fill="#fff">${dots}</g></g>${edge}`;
}
function akHead(p,a,color,sz=13){const x1=p.x-sz*Math.cos(a-.42),y1=p.y-sz*Math.sin(a-.42),x2=p.x-sz*Math.cos(a+.42),y2=p.y-sz*Math.sin(a+.42);return`<path d="M${p.x.toFixed(1)} ${p.y.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}Z" fill="${color}"/>`}
/* Trait d'un déplacement : course (plein), conduite (ondulé), passe (pointillés), tir (épais) */
function akStroke(spts,t,op=1,extra='',k=1){
  if(spts.length<2)return'';const color=AK_TRC[t]||'#fff';
  let pts=spts;
  if(t==='conduite'){const out=[];let acc=0;out.push(spts[0]);
    for(let i=1;i<spts.length;i++){const a=spts[i-1],b=spts[i],dl=akDist(a,b);if(!dl)continue;const nx=-(b.y-a.y)/dl,ny=(b.x-a.x)/dl,steps=Math.max(1,Math.ceil(dl/4));
      for(let k=1;k<=steps;k++){acc+=dl/steps;const x=a.x+(b.x-a.x)*k/steps,y=a.y+(b.y-a.y)*k/steps,w=Math.sin(acc/(16*k)*2*Math.PI)*4.5*k;out.push({x:x+nx*w,y:y+ny*w})}}
    out[out.length-1]=spts[spts.length-1];pts=out}
  const last=spts[spts.length-1];let j=spts.length-2;while(j>0&&akDist(spts[j],last)<6)j--;const pv=spts[j],a=Math.atan2(last.y-pv.y,last.x-pv.x);
  const end={x:last.x-Math.cos(a)*7*k,y:last.y-Math.sin(a)*7*k};const body=pts.slice(0,-1).concat([end]);
  const sw=(t==='tir'?5:3.2)*k,da=t==='passe'?` stroke-dasharray="${11*k} ${8*k}"`:t==='tir'?` stroke-dasharray="${16*k} ${6*k}"`:'';
  return`<g opacity="${op}"${extra}><polyline points="${body.map(p=>p.x.toFixed(1)+','+p.y.toFixed(1)).join(' ')}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="${sw+3}" stroke-linecap="round" stroke-linejoin="round"${da}/><polyline points="${body.map(p=>p.x.toFixed(1)+','+p.y.toFixed(1)).join(' ')}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${da}/>${akHead(last,a,color,(t==='tir'?17:14)*k)}</g>`;
}
function akObj(o,p,V,doc,opt){
  const k=opt.k||1,out=akObj1(o,p,V,doc,opt);
  if(k===1||o.k==='zone'||o.k==='fl')return out;
  return out.replace(/^<g class="([^"]*)"([^>]*)>/,(m,c,a)=>`<g class="${c}"${a} transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${k.toFixed(2)}) translate(${(-p.x).toFixed(1)} ${(-p.y).toFixed(1)})">`);
}
function akObj1(o,p,V,doc,opt){
  const sel=opt.sel?.has(o.id),id=opt.ids?` data-o="${akE(o.id)}"`:'',x=p.x.toFixed(1),y=p.y.toFixed(1);
  const ring=r=>sel?`<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#ffd24d" stroke-width="3.5" stroke-dasharray="5 3"/>`:'';
  const rot=a=>` transform="rotate(${V.A(a||0)} ${x} ${y})"`;
  if(o.k==='j'){const c=doc.cols[o.tm]||'#c0221b',ink=akInk(c),nm=o.lab||(o.jid&&opt.name?opt.name(o.jid):'');
    return`<g class="ak-o"${id}><circle cx="${x}" cy="${+y+2.5}" r="17" fill="rgba(0,0,0,.32)"/><circle cx="${x}" cy="${y}" r="16" fill="${c}" stroke="${ink==='#ffffff'?'#ffffff':'#0b1b33'}" stroke-width="2.5"/>${/^G/.test(o.tm)?`<circle cx="${x}" cy="${y}" r="11.5" fill="none" stroke="${ink}" stroke-width="1.2" opacity=".55"/>`:''}<text x="${x}" y="${+y+6}" text-anchor="middle" font-family="Barlow Condensed,Arial Narrow,sans-serif" font-weight="700" font-size="17" fill="${ink}">${akE(o.n)}</text>${nm?`<text x="${x}" y="${+y+33}" text-anchor="middle" font-family="Barlow,Arial,sans-serif" font-weight="600" font-size="13" fill="#fff" stroke="rgba(0,0,0,.75)" stroke-width="3" paint-order="stroke">${akE(nm)}</text>`:''}${ring(22)}</g>`}
  if(o.k==='ball')return`<g class="ak-o"${id}><circle cx="${x}" cy="${y}" r="8" fill="#fff" stroke="#111" stroke-width="2"/><path d="M${x} ${+y-3.2}l3 2.2-1.1 3.5h-3.8l-1.1-3.5z" fill="#111"/>${ring(14)}</g>`;
  const c=o.c||AK_EQ[o.k]?.[1]||'#fff';
  if(o.k==='plot')return`<g class="ak-o"${id}><path d="M${x} ${+y-12}L${+x+9} ${+y+8}H${+x-9}Z" fill="${c}" stroke="rgba(0,0,0,.45)" stroke-width="1.5"/>${ring(16)}</g>`;
  if(o.k==='coupelle')return`<g class="ak-o"${id}><ellipse cx="${x}" cy="${y}" rx="8" ry="5" fill="${c}" stroke="rgba(0,0,0,.45)" stroke-width="1.5"/><ellipse cx="${x}" cy="${+y-1}" rx="2.6" ry="1.6" fill="rgba(0,0,0,.35)"/>${ring(13)}</g>`;
  if(o.k==='piquet')return`<g class="ak-o"${id}><line x1="${x}" y1="${+y-22}" x2="${x}" y2="${y}" stroke="${c}" stroke-width="4" stroke-linecap="round"/><ellipse cx="${x}" cy="${y}" rx="6" ry="3" fill="rgba(0,0,0,.4)"/>${ring(15)}</g>`;
  if(o.k==='mannequin')return`<g class="ak-o"${id}><circle cx="${x}" cy="${+y-14}" r="5.5" fill="${c}" stroke="rgba(0,0,0,.5)" stroke-width="1.5"/><rect x="${+x-7}" y="${+y-8}" width="14" height="20" rx="4" fill="${c}" stroke="rgba(0,0,0,.5)" stroke-width="1.5"/>${ring(18)}</g>`;
  if(o.k==='cerceau'){const r=Math.max(8,.45*V.s);return`<g class="ak-o"${id}><circle cx="${x}" cy="${y}" r="${r.toFixed(1)}" fill="rgba(0,0,0,0.01)" stroke="${c}" stroke-width="3"/>${ring(r+6)}</g>`}
  if(o.k==='minibut'||o.k==='but'){const wm=o.w||(o.k==='but'?(AK_FMT[doc.ter.f].goal||5):2),w=Math.max(o.k==='but'?30:18,wm*V.s),dp=Math.max(7,w*.2);
    return`<g class="ak-o"${id}><g${rot(o.r)}><rect x="${+x-w/2}" y="${y}" width="${w}" height="${dp}" fill="rgba(255,255,255,.18)" stroke="${c}" stroke-width="${o.k==='but'?3.5:2.5}"/><path d="M${+x-w/4} ${y}v${dp}M${x} ${y}v${dp}M${+x+w/4} ${y}v${dp}" stroke="${c}" stroke-width="1" opacity=".6"/></g>${ring(w/2+6)}</g>`}
  if(o.k==='echelle'){const wm=o.w||4,w=Math.max(40,wm*V.s),h=Math.max(10,.55*V.s);let rungs='';for(let i=1;i<6;i++)rungs+=`M${(+x-w/2+w*i/6).toFixed(1)} ${(+y-h/2).toFixed(1)}v${h.toFixed(1)}`;
    return`<g class="ak-o"${id}><g${rot(o.r)}><rect x="${+x-w/2}" y="${+y-h/2}" width="${w}" height="${h}" fill="none" stroke="${c}" stroke-width="2.5"/><path d="${rungs}" stroke="${c}" stroke-width="2"/></g>${ring(w/2+5)}</g>`}
  if(o.k==='haie'){const w=Math.max(16,(o.w||1)*V.s);return`<g class="ak-o"${id}><g${rot(o.r)}><rect x="${+x-w/2}" y="${+y-3}" width="${w}" height="6" rx="2" fill="${c}" stroke="rgba(0,0,0,.45)" stroke-width="1.2"/><path d="M${+x-w/2+2} ${+y+3}v5M${+x+w/2-2} ${+y+3}v5" stroke="${c}" stroke-width="2.5"/></g>${ring(w/2+6)}</g>`}
  if(o.k==='zone'){const a=V.S({x:o.x,y:o.y}),b=V.S({x:o.x+o.w,y:o.y+o.h}),r={x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(b.x-a.x),h:Math.abs(b.y-a.y)},zc=o.c||'#ffffff';
    return`<g class="ak-o ak-z"${id}><rect x="${r.x.toFixed(1)}" y="${r.y.toFixed(1)}" width="${r.w.toFixed(1)}" height="${r.h.toFixed(1)}" fill="${zc}" fill-opacity=".14" stroke="${zc}" stroke-width="${sel?3.5:2.5}" ${o.dash===false?'':'stroke-dasharray="10 6"'}/>${o.lab&&doc.type!=='tactique'?`<text x="${(r.x+8).toFixed(1)}" y="${(r.y+22*(opt.k||1)).toFixed(1)}" font-family="Barlow Condensed,Arial Narrow,sans-serif" font-weight="700" font-size="${20*(opt.k||1)}" fill="#fff" stroke="rgba(0,0,0,.6)" stroke-width="3" paint-order="stroke">${akE(o.lab)}</text>`:''}${sel&&opt.ids&&opt.zdim===o.id?`<text x="${(r.x+r.w/2).toFixed(1)}" y="${(r.y+r.h/2+7).toFixed(1)}" text-anchor="middle" font-family="Barlow,Arial" font-weight="700" font-size="${18*(opt.k||1)}" fill="#ffd24d" stroke="rgba(0,0,0,.7)" stroke-width="3" paint-order="stroke">${akFm(o.w)} × ${akFm(o.h)} m</text>`:''}${sel&&opt.ids?`<rect data-zh="${akE(o.id)}" x="${(r.x+r.w-9*(opt.k||1)).toFixed(1)}" y="${(r.y+r.h-9*(opt.k||1)).toFixed(1)}" width="${18*(opt.k||1)}" height="${18*(opt.k||1)}" rx="3" fill="#ffd24d" stroke="#0b1b33" stroke-width="2" style="cursor:nwse-resize"/>`:''}</g>`}
  if(o.k==='txt')return`<g class="ak-o"${id}><text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" font-family="Barlow Condensed,Arial Narrow,sans-serif" font-weight="700" font-size="${o.sz||22}" fill="${o.c||'#fff'}" stroke="rgba(0,0,0,.7)" stroke-width="4" paint-order="stroke">${akE(o.txt)}</text>${sel?`<rect x="${+x-((o.txt||'').length*(o.sz||22)*.28+8)}" y="${+y-(o.sz||22)*.7}" width="${(o.txt||'').length*(o.sz||22)*.56+16}" height="${(o.sz||22)*1.4}" fill="none" stroke="#ffd24d" stroke-width="2.5" stroke-dasharray="5 3"/>`:''}</g>`;
  if(o.k==='fl'){const a=V.S({x:o.x,y:o.y}),b=V.S({x:o.x2,y:o.y2});const line=[a,b];
    return`<g class="ak-o"${id}><line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="transparent" stroke-width="18"/>${akStroke(line,o.t,1,'',opt.k||1)}${sel?`<circle cx="${a.x}" cy="${a.y}" r="6" fill="#ffd24d"/>`:''}${sel&&opt.ids?`<circle data-fh="${akE(o.id)}" cx="${b.x}" cy="${b.y}" r="${9*(opt.k||1)}" fill="#ffd24d" stroke="#0b1b33" stroke-width="2"/>`:''}</g>`}
  return'';
}
const akOrder={zone:0,fl:1,txt:5,plot:2,coupelle:2,piquet:2,mannequin:2,minibut:2,but:2,echelle:2,cerceau:2,haie:2,j:3,ball:4};
/* Tout le schéma en SVG.
   opt : orient, seq (séquence affichée) | 'all', pos (positions imposées), sel, ids, handles, name, lines, ballLines, edit */
function akMarkup(doc,opt={}){
  const V=akView(doc,opt.orient||'h'),sc=opt.sc||akSched(doc);
  const seq=opt.seq==='all'?1:Math.min(sc.n,opt.seq||1),pos=opt.pos||sc.st[seq];
  let paths='';
  const showSeq=k=>opt.seq==='all'||k===seq;
  if(opt.lines!==false||opt.ballLines!==false)for(let k=1;k<=sc.n;k++){if(!showSeq(k))continue;
    sc.legs[k].forEach(l=>{if(l.o.k==='ball'?opt.ballLines===false:opt.lines===false)return;
      const sp=l.sm.pts.map(V.S);paths+=akStroke(sp,l.m.t,opt.dim?.4:.95,opt.ids?` data-p="${akE(l.o.id)}"`:'',opt.k||1);
      if(opt.seq==='all'&&sc.n>1){const q=sp[Math.floor(sp.length/2)];paths+=`<g><circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="10" fill="#0b1b33" stroke="#fff" stroke-width="1.5"/><text x="${q.x.toFixed(1)}" y="${(q.y+4.5).toFixed(1)}" text-anchor="middle" font-family="Barlow,Arial" font-weight="700" font-size="12" fill="#fff">${k}</text></g>`}})}
  const objs=doc.objs.slice().sort((a,b)=>(akOrder[a.k]??2)-(akOrder[b.k]??2));
  const low=objs.filter(o=>(akOrder[o.k]??2)<3).map(o=>akObj(o,V.S(pos[o.id]||o),V,doc,opt)).join('');
  const top=objs.filter(o=>(akOrder[o.k]??2)>=3).map(o=>akObj(o,V.S(pos[o.id]||o),V,doc,opt)).join('');
  return{V,sc,svg:akPitch(doc,V)+low+paths+top+(opt.extra?opt.extra(V,sc):'')};
}
/* Aperçu statique (bibliothèque, partage, fiche de séance) */
function akMini(doc,cls='mini',orient){
  const d=akNorm(doc);const m=akMarkup(d,{orient:orient||'h',seq:'all',k:1.7,name:typeof akNameOf==='function'?akNameOf:null});
  return`<svg class="${cls}" viewBox="0 0 ${m.V.w} ${m.V.h}" role="img" aria-label="Schéma${d.nom?' : '+akE(d.nom):''}">${m.svg}</svg>`;
}
function akNameOf(jid){try{return CO.S.joueurs.find(j=>j.id===jid)?.nom||''}catch(e){return''}}

/* ================= ÉDITEUR ================= */
let akProf='tac';const AKP={};const AK_PTEAMS={tac:['A','B','GA','GB'],ent:Object.keys(AK_TEAMS)};
let AD=akNew(),AKsc=null,akOr='h',akSeq=1,akSel=new Set(),akMode='sel',akAddK=null,akTrace=null,akDrag=null,akHist=[],akFut=[],akEditId=null,akDirty=false,akLink=null,akTab='terrain';
let akAnim=null,akHold=null,akSpeed=1,akLines=true,akBallLines=true,akVideo=false;
const akSvg=()=>document.getElementById('akSvg');
function akSnapshot(){return JSON.stringify({ter:AD.ter,objs:AD.objs,nseq:AD.nseq,cols:AD.cols})}
function akPush(){akHist.push(akSnapshot());if(akHist.length>80)akHist.shift();akFut=[];akSetDirty(true)}
function akRestore(s){const o=JSON.parse(s);Object.assign(AD,o);akSel=new Set([...akSel].filter(id=>AD.objs.some(x=>x.id===id)));akSeq=Math.min(akSeq,AD.nseq);akStop(true);akRender();akPanels()}
function akUndo(){if(!akHist.length)return;akFut.push(akSnapshot());akRestore(akHist.pop());akSetDirty(true)}
function akRedo(){if(!akFut.length)return;akHist.push(akSnapshot());akRestore(akFut.pop());akSetDirty(true)}
function akSetDirty(v){akDirty=v;const e=document.getElementById('akState');if(e)e.textContent=v?(akEditId?'Modifications non enregistrées':'Schéma non enregistré'):(akEditId?'Enregistré':'')}
const akObjById=id=>AD.objs.find(o=>o.id===id);
const akCurPos=()=>{AKsc=akSched(AD);return akHold||AKsc.st[Math.min(akSeq,AKsc.n)]};

function akRender(framePos){
  const svg=akSvg();if(!svg)return;
  const handles=(V,sc)=>{
    let h='';
    if(akMarq){const a=V.S(akMarq.a),b=V.S(akMarq.b);h+=`<rect x="${Math.min(a.x,b.x)}" y="${Math.min(a.y,b.y)}" width="${Math.abs(b.x-a.x)}" height="${Math.abs(b.y-a.y)}" fill="rgba(255,210,77,.12)" stroke="#ffd24d" stroke-dasharray="6 4" stroke-width="2"/>`}
    if(akZoneNew){const a=V.S(akZoneNew.a),b=V.S(akZoneNew.b),zw=Math.abs(akZoneNew.b.x-akZoneNew.a.x),zh=Math.abs(akZoneNew.b.y-akZoneNew.a.y);h+=`<rect x="${Math.min(a.x,b.x)}" y="${Math.min(a.y,b.y)}" width="${Math.abs(b.x-a.x)}" height="${Math.abs(b.y-a.y)}" fill="rgba(255,255,255,.12)" stroke="#fff" stroke-dasharray="8 5" stroke-width="2.5"/><text x="${((a.x+b.x)/2).toFixed(1)}" y="${((a.y+b.y)/2+7).toFixed(1)}" text-anchor="middle" font-family="Barlow,Arial" font-weight="700" font-size="${20*akK}" fill="#ffd24d" stroke="rgba(0,0,0,.7)" stroke-width="3" paint-order="stroke">${akFm(zw)} × ${akFm(zh)} m</text>`}
    if(akAnim||framePos)return h;
    const one=akSel.size===1?akObjById([...akSel][0]):null;
    if(one&&(one.k==='j'||one.k==='ball')){const l=sc.legs[Math.min(akSeq,sc.n)]?.find(l=>l.o===one);
      if(l){l.m.path.forEach((p,k)=>{const a=l.full[k],b=l.full[k+1],o=l.m.bends[k],mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2},hp=o?{x:mid.x+o.x,y:mid.y+o.y}:mid,q=V.S(hp),w=V.S(b);
        const z=akK;h+=`<rect data-h="b|${k}" x="${(q.x-7*z).toFixed(1)}" y="${(q.y-7*z).toFixed(1)}" width="${14*z}" height="${14*z}" transform="rotate(45 ${q.x.toFixed(1)} ${q.y.toFixed(1)})" fill="#ffd24d" stroke="#0b1b33" stroke-width="2" style="cursor:grab"/>`;
        h+=`<circle data-h="w|${k}" cx="${w.x.toFixed(1)}" cy="${w.y.toFixed(1)}" r="${9*z}" fill="#fff" stroke="#0b1b33" stroke-width="2.5" style="cursor:grab"/>`})}}
    if(akTrace&&akHover){const o=akObjById(akTrace.id),m=o?.mv.find(m=>m.seq===akTrace.seq),last=m?.path.length?m.path[m.path.length-1]:akCurPos()[akTrace.id];if(last){const a=V.S(last),b=V.S(akHover);h+=`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#ffd24d" stroke-width="2.5" stroke-dasharray="6 5"/>`}}
    return h};
  const pos=framePos||akCurPos();
  const V0=akView(AD,akOr),cw=svg.clientWidth||svg.parentElement?.clientWidth||1000;akK=Math.max(1,Math.min(2.6,13/(16*Math.min(cw/V0.w,(svg.clientHeight||cw*V0.h/V0.w)/V0.h))));
  const m=akMarkup(AD,{zdim:akDrag?.type==='zr'&&akDrag.pushed?akDrag.o.id:null,k:akK,orient:akOr,seq:akSeq,pos,sc:AKsc,sel:akAnim?new Set():akSel,ids:!akAnim,name:akNameOf,lines:akLines||(akTab==='anim'&&!akAnim)||akMode==='trace',ballLines:akBallLines||akMode==='trace',extra:handles});
  svg.setAttribute('viewBox',`0 0 ${m.V.w} ${m.V.h}`);svg.innerHTML=m.svg;AKV=m.V;
  svg.classList.toggle('ak-add',akMode!=='sel');
}
let akK=1,AKV=null,akMarq=null,akZoneNew=null,akHover=null;

/* ----- coordonnées ----- */
function akPt(e){const svg=akSvg(),p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const r=p.matrixTransform(svg.getScreenCTM().inverse());return AKV.M(r)}
const akClamp=p=>({x:akR(Math.min(AKV.vis+AKV.pad*.6,Math.max(-AKV.pad*.6,p.x))),y:akR(Math.min(AKV.W+AKV.pad*.6,Math.max(-AKV.pad*.6,p.y)))});

/* ----- ajout d'éléments ----- */
function akNextNum(tm){if(/^G/.test(tm))return'1';const ns=AD.objs.filter(o=>o.k==='j'&&o.tm===tm).map(o=>parseInt(o.n)||0);return String(Math.max(tm==='A'||tm==='B'?1:0,...ns)+1)}
function akAddAt(kind,p){
  akPush();let o;
  if(kind.startsWith('j:')){const tm=kind.slice(2);o={id:akId(),k:'j',tm,n:akNextNum(tm),x:p.x,y:p.y,mv:[]}}
  else if(kind==='ball')o={id:akId(),k:'ball',x:p.x,y:p.y,mv:[]};
  else if(kind==='txt')o={id:akId(),k:'txt',txt:'Texte',sz:22,x:p.x,y:p.y};
  else if(kind.startsWith('fl:')){const len=Math.max(4,AKV.vis*.12);const dx=AKV.o==='h'?len:0,dy=AKV.o==='h'?0:0;o={id:akId(),k:'fl',t:kind.slice(3),x:p.x,y:p.y,x2:akR(p.x+(AKV.o==='h'?len:len)),y2:p.y};void dx;void dy}
  else if(AK_EQ[kind])o={id:akId(),k:kind,x:p.x,y:p.y,r:(kind==='minibut'||kind==='but')?(p.x>AKV.vis/2?270:90):0};
  if(!o)return;AD.objs.push(o);akSel=new Set([o.id]);
  akSetMode('sel');if(kind==='txt'||kind.startsWith('fl:'))akTabSet('sel');
  akRender();akPanels();
}
function akPlace(side,form){
  akPush();const tmF=side==='A'?'A':'B',tmG=side==='A'?'GA':'GB';
  AD.objs=AD.objs.filter(o=>!(o.k==='j'&&(o.tm===tmF||o.tm===tmG)));
  let n=0;akSpots(AD,form,side).forEach(p=>{AD.objs.push({id:akId(),k:'j',tm:p.gk?tmG:tmF,n:p.gk?'1':String(AK_FMT[AD.ter.f].gk?++n+1:++n),x:p.x,y:p.y,mv:[]})});
  if(!AD.objs.some(o=>o.k==='ball')){const g=AD.objs.find(o=>o.tm==='GA');AD.objs.push({id:akId(),k:'ball',x:g?akR(g.x+2):akR(AD.ter.L/2),y:g?akR(g.y+1.5):akR(AD.ter.W/2),mv:[]})}
  akSel.clear();akRender();akPanels();
}
function akPlaceMatch(mid){
  const m=CO.S.matchs.find(x=>x.id===mid);if(!m)return;
  const ids=(Array.isArray(m.rot)&&m.rot[0]?.length?m.rot[0]:m.conv)||[];
  const P=ids.map(id=>CO.S.joueurs.find(j=>j.id===id)).filter(Boolean).sort(CO.byPos);
  if(!P.length){CO.toast('Aucun titulaire pour ce match : remplis la 1re tranche des rotations.');return}
  const F=AK_FMT[AD.ter.f];const form=document.getElementById('akFormA').value||F.forms[0];
  akPlace('A',form);const sp=AD.objs.filter(o=>o.k==='j'&&(o.tm==='A'||o.tm==='GA'));
  const gk=P.filter(j=>j.poste==='Gardien'),fp=P.filter(j=>j.poste!=='Gardien');
  sp.forEach(o=>{const j=o.tm==='GA'?(gk.shift()||fp.shift()):(fp.shift()||gk.shift());if(j)o.jid=j.id});
  const left=gk.length+fp.length;akRender();akPanels();CO.toast(left?`${left} joueur${left>1?'s':''} de plus que de places : ajoute-les à la main.`:'Titulaires placés')
}

/* ----- interactions sur le terrain ----- */
function akDown(e){
  if(akAnim||e.button>0)return;const svg=akSvg();
  if(akHold){akHold=null}
  const p=akPt(e),tg=e.target;
  if(akMode==='trace'){akTraceAdd(akClamp(p));return}
  if(akMode==='add'){
    if(akAddK==='zone'){akZoneNew={a:akClamp(p),b:akClamp(p)};svg.setPointerCapture(e.pointerId);return}
    akAddAt(akAddK,akClamp(p));return}
  const h=tg.closest('[data-h]'),zh=tg.closest('[data-zh]'),fh=tg.closest('[data-fh]'),og=tg.closest('[data-o]');
  if(h){const one=akObjById([...akSel][0]);const[kind,k]=h.dataset.h.split('|');const now=Date.now();
    if(akLastTap&&akLastTap.h===h.dataset.h&&now-akLastTap.t<350){akLastTap=null;akHandleDbl(one,kind,+k);return}
    akLastTap={h:h.dataset.h,t:now};akDrag={type:'h',o:one,kind,k:+k,pushed:false};svg.setPointerCapture(e.pointerId);return}
  if(zh){akDrag={type:'zr',o:akObjById(zh.dataset.zh),pushed:false};svg.setPointerCapture(e.pointerId);return}
  if(fh){akDrag={type:'fe',o:akObjById(fh.dataset.fh),pushed:false};svg.setPointerCapture(e.pointerId);return}
  if(og){const id=og.dataset.o;
    if(e.shiftKey||e.metaKey||e.ctrlKey){akSel.has(id)?akSel.delete(id):akSel.add(id);akRender();akPanels();return}
    if(!akSel.has(id)){akSel=new Set([id])}
    akDrag={type:'o',start:p,last:p,pushed:false,moved:false};svg.setPointerCapture(e.pointerId);akRender();akPanels();return}
  akMarq={a:p,b:p,add:e.shiftKey};svg.setPointerCapture(e.pointerId);
}
let akLastTap=null;
function akMove(e){
  if(akAnim)return;const p=akPt(e);
  if(akMode==='trace'){akHover=p;akRender();return}
  if(akZoneNew){akZoneNew.b=akClamp(p);akRender();return}
  if(akMarq){akMarq.b=p;akRender();return}
  if(!akDrag)return;
  if(!akDrag.pushed){if(akDrag.start&&akDist(akDrag.start,p)<.4)return;akPush();akDrag.pushed=true}
  const d=akDrag;
  if(d.type==='o'){const dx=p.x-d.last.x,dy=p.y-d.last.y;d.last=p;d.moved=true;akShift(dx,dy)}
  else if(d.type==='h'){const m=d.o.mv.find(m=>m.seq===akSeq);if(!m)return;const q=akClamp(p);
    if(d.kind==='w'){m.path[d.k]=q}else{const sc=akSched(AD),l=sc.legs[akSeq].find(l=>l.o===d.o);const a=l.full[d.k],b=l.full[d.k+1];m.bends[d.k]={x:akR(q.x-(a.x+b.x)/2),y:akR(q.y-(a.y+b.y)/2)}}
    akAutoDur(d.o,m)}
  else if(d.type==='zr'){const q=akClamp(p),o=d.o;
    if(AKV.o==='h'){o.w=akR(Math.max(1,q.x-o.x));o.h=akR(Math.max(1,q.y-o.y))}else{const nx=Math.min(q.x,o.x+o.w-1);o.w=akR(o.x+o.w-nx);o.x=nx;o.h=akR(Math.max(1,q.y-o.y))}}
  else if(d.type==='fe'){const q=akClamp(p);d.o.x2=q.x;d.o.y2=q.y}
  akRender();
}
function akUp(e){
  if(akZoneNew){const a=akZoneNew.a,b=akZoneNew.b;akZoneNew=null;let x=Math.min(a.x,b.x),y=Math.min(a.y,b.y),w=Math.abs(b.x-a.x),h=Math.abs(b.y-a.y);
    if(w<1.5&&h<1.5){w=Math.min(20,AKV.vis*.3);h=Math.min(15,AKV.W*.35);x=akR(a.x-w/2);y=akR(a.y-h/2)}
    akPush();const n=AD.objs.filter(o=>o.k==='zone').length+1;const o={id:akId(),k:'zone',x:akR(x),y:akR(y),w:akR(w),h:akR(h)};if(akProf==='ent')o.lab='Atelier '+n;AD.objs.push(o);akSel=new Set([o.id]);akSetMode('sel');akRender();akPanels();return}
  if(akMarq){const a=akMarq.a,b=akMarq.b,add=akMarq.add;akMarq=null;
    if(akDist(a,b)<.6){if(!add)akSel.clear()}else{const x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x),y0=Math.min(a.y,b.y),y1=Math.max(a.y,b.y),pos=akCurPos();
      if(!add)akSel.clear();AD.objs.forEach(o=>{const q=pos[o.id]||o;if(q.x>=x0&&q.x<=x1&&q.y>=y0&&q.y<=y1)akSel.add(o.id)})}
    akRender();akPanels();return}
  if(akDrag){const moved=akDrag.pushed;akDrag=null;if(moved){akRender();akPanels()}}
}
/* Déplacer la sélection : un seul pion au-delà de la 1re séquence = on déplace l'arrivée de son dernier tracé */
function akShift(dx,dy){
  const many=akSel.size>1;
  akSel.forEach(id=>{const o=akObjById(id);if(!o)return;
    if(many){o.x=akR(o.x+dx);o.y=akR(o.y+dy);if(o.k==='fl'){o.x2=akR(o.x2+dx);o.y2=akR(o.y2+dy)}(o.mv||[]).forEach(m=>m.path.forEach(p=>{p.x=akR(p.x+dx);p.y=akR(p.y+dy)}));return}
    const prev=(o.mv||[]).filter(m=>m.seq<akSeq&&m.path.length).sort((a,b)=>b.seq-a.seq)[0];
    if(prev){const e=prev.path[prev.path.length-1];e.x=akR(e.x+dx);e.y=akR(e.y+dy)}
    else{o.x=akR(o.x+dx);o.y=akR(o.y+dy);if(o.k==='fl'){o.x2=akR(o.x2+dx);o.y2=akR(o.y2+dy)}}
  });
}
function akHandleDbl(o,kind,k){if(!o)return;const m=o.mv.find(m=>m.seq===akSeq);if(!m)return;akPush();
  if(kind==='b')m.bends[k]=null;else{m.path.splice(k,1);m.bends.splice(k,1);if(m.bends[k])m.bends[k]=null;if(!m.path.length)o.mv=o.mv.filter(x=>x!==m)}
  akAutoDur(o,m);akRender();akPanels()}
function akAutoDur(o,m){if(m.manual)return;const sc=akSched(AD),l=sc.legs[akSeq]?.find(l=>l.m===m);if(!l)return;m.dur=akR(Math.min(8,Math.max(.6,l.sm.len/(AK_SPEED[m.t]||6))))}

/* ----- tracés ----- */
function akTraceStart(t){
  const o=akObjById([...akSel][0]);if(!o||(o.k!=='j'&&o.k!=='ball'))return;
  akPush();o.mv=o.mv.filter(m=>m.seq!==akSeq);o.mv.push({seq:akSeq,path:[],bends:[],t,d:0,dur:1.5});
  akTrace={id:o.id,seq:akSeq};akSetMode('trace');akRender();akPanels();
}
function akTraceAdd(p){const o=akObjById(akTrace?.id);if(!o)return;const m=o.mv.find(m=>m.seq===akTrace.seq);if(!m)return;
  const last=m.path.length?m.path[m.path.length-1]:akCurPos()[o.id];if(last&&akDist(last,p)<.8){akTraceEnd();return}
  m.path.push(p);m.bends.push(null);akAutoDur(o,m);akRender();akCtx()}
function akTraceEnd(){if(!akTrace){akSetMode('sel');return}const o=akObjById(akTrace.id),m=o?.mv.find(m=>m.seq===akTrace.seq);
  if(o&&m&&!m.path.length)o.mv=o.mv.filter(x=>x!==m);akTrace=null;akHover=null;akSetMode('sel');akRender();akPanels()}
function akSetMode(m,k){akMode=m;akAddK=m==='add'?k:null;if(m!=='trace'){akTrace=null;akHover=null}
  document.querySelectorAll('[data-akadd]').forEach(b=>b.setAttribute('aria-pressed',String(m==='add'&&b.dataset.akadd===k)));akCtx()}

/* ----- séquences ----- */
function akSeqGo(k){akStop(true);akSeq=Math.max(1,Math.min(AD.nseq,k));if(akTrace)akTraceEnd();akRender();akPanels()}
function akSeqAdd(){akPush();AD.nseq++;akSeqGo(AD.nseq)}
function akSeqDel(){if(AD.nseq<=1){akPush();AD.objs.forEach(o=>{if(o.mv)o.mv=[]});akRender();akPanels();return}
  akPush();const k=akSeq;AD.objs.forEach(o=>{if(!o.mv)return;o.mv=o.mv.filter(m=>m.seq!==k);o.mv.forEach(m=>{if(m.seq>k)m.seq--})});AD.nseq--;akSeqGo(Math.min(k,AD.nseq))}

/* ----- animation ----- */
function akPlay(){
  if(akAnim){akAnim.paused=!akAnim.paused;if(!akAnim.paused){akAnim.t0=performance.now()-akAnim.el*1000/akSpeed;requestAnimationFrame(akFrame)}akCtx();akBar();return}
  if(akTrace)akTraceEnd();const sc=akSched(AD);if(sc.total<=0){CO.toast('Trace d’abord un déplacement ou une passe.');return}
  const from=+(document.getElementById('akFrom')?.value||1),start=sc.T[Math.min(from,sc.n)];
  akHold=null;akAnim={sc,t:start,el:0,start,t0:performance.now(),paused:false};requestAnimationFrame(akFrame);akBar();akCtx();
}
function akFrame(now){
  const a=akAnim;if(!a||a.paused)return;a.el=(now-a.t0)/1000*akSpeed;const t=a.start+a.el;
  if(t>=a.sc.total){akHold=a.sc.end;akAnim=null;akRender();akBar();akCtx();return}
  let k=1;while(k<a.sc.n&&t>=a.sc.T[k+1])k++;if(k!==akSeq){akSeq=k;akSeqChips()}
  akRender(akPosAt(AD,a.sc,t));akPlayhead(t);requestAnimationFrame(akFrame);
}
function akStop(silent){akAnim=null;akHold=null;if(!silent){akRender();akBar();akCtx()}}
function akPlayhead(){}

/* ================= INTERFACE ================= */
const akQ=id=>document.getElementById(id);
function akTabSet(t){akTab=t;document.querySelectorAll('[data-aktab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.aktab===t)));document.querySelectorAll('[data-akp]').forEach(p=>p.hidden=p.dataset.akp!==t);akPanels();akRender()}
function akSeqChips(){const c=akQ('akSeqs');if(!c)return;let h='';for(let k=1;k<=AD.nseq;k++)h+=`<button class="sm" data-akseq="${k}" aria-pressed="${k===akSeq}" title="Séquence ${k}">${k}</button>`;
  c.innerHTML=h+`<button class="sm ghost" data-akseq="+" title="Ajouter une séquence" aria-label="Ajouter une séquence">+</button>`;
  const f=akQ('akFrom');if(f){const v=+f.value||1;f.innerHTML=Array.from({length:AD.nseq},(_,i)=>`<option value="${i+1}">Dès la séq. ${i+1}</option>`).join('');f.value=Math.min(v,AD.nseq)}}
function akBar(){const b=akQ('akPlay');if(b){b.textContent=akAnim?(akAnim.paused?'▶ Reprendre':'❚❚ Pause'):'▶ Lancer';b.classList.toggle('pri',!akAnim||akAnim.paused)}
  const u=akQ('akUndo'),r=akQ('akRedo');if(u)u.disabled=!akHist.length;if(r)r.disabled=!akFut.length;const rs=akQ('akReset');if(rs)rs.hidden=!(akAnim||akHold)}
/* barre contextuelle sous le terrain : ce qu'on peut faire tout de suite */
function akCtx(){
  const c=akQ('akCtx');if(!c)return;akBar();
  if(akMode==='trace'){const o=akObjById(akTrace?.id),m=o?.mv.find(m=>m.seq===akTrace.seq);c.innerHTML=`<span class="mut">Touche le terrain pour ajouter des points${m?.path.length?` (${m.path.length})`:''}. Touche le dernier point pour finir.</span><button class="sm pri" data-akdo="tend">Terminer le tracé</button>`;return}
  if(akMode==='add'){c.innerHTML=`<span class="mut">${akAddK==='zone'?'Fais glisser sur le terrain pour dessiner la zone (ou touche une fois pour une zone de 20 × 15 m).':'Touche le terrain à l’endroit voulu.'}</span><button class="sm ghost" data-akdo="addend">Annuler</button>`;return}
  if(akAnim){c.innerHTML=`<span class="mut">Animation : séquence ${akSeq}/${AD.nseq}</span>`;return}
  if(!akSel.size){c.innerHTML=`<span class="mut">${akHold?'Fin de l’animation. ':''}Touche un pion pour le sélectionner, glisse pour le déplacer. Glisse sur une partie vide pour en sélectionner plusieurs.</span>`;return}
  const one=akSel.size===1?akObjById([...akSel][0]):null;let h=`<b>${akSel.size>1?akSel.size+' éléments':akLabel(one)}</b>`;
  if(one?.k==='j')h+=`<button class="sm pri" data-akdo="tr:course">Course</button><button class="sm" data-akdo="tr:conduite">Conduite</button>`;
  if(one?.k==='ball')h+=`<button class="sm pri" data-akdo="tr:passe">Passe</button><button class="sm" data-akdo="tr:tir">Tir</button>`;
  if(one&&AK_EQ[one.k]&&one.k!=='plot'&&one.k!=='coupelle'&&one.k!=='piquet'&&one.k!=='mannequin'&&one.k!=='cerceau')h+=`<button class="sm" data-akdo="rot:-45" aria-label="Tourner à gauche">⟲</button><button class="sm" data-akdo="rot:45" aria-label="Tourner à droite">⟳</button>`;
  if(one?.k==='zone')h+=`<span class="ak-sw ak-sw-s" role="group" aria-label="Couleur de la zone">${AK_SWATCH.map(c=>`<button type="button" data-akc="${c}" style="background:${c}" aria-label="Couleur ${c}" aria-pressed="${(one.c||'#ffffff')===c}"></button>`).join('')}</span>`;
  h+=`<button class="sm" data-akdo="dup">Dupliquer</button><button class="sm danger ghost" data-akdo="del">Supprimer</button>`;
  c.innerHTML=h;
}
function akLabel(o){if(!o)return'';if(o.k==='j')return`${AK_TEAMS[o.tm]} n° ${o.n}${o.jid?' · '+akNameOf(o.jid):''}`;if(o.k==='ball')return'Ballon';if(o.k==='zone')return o.lab||'Zone';if(o.k==='txt')return'Texte';if(o.k==='fl')return'Flèche '+AK_TR[o.t].toLowerCase();return AK_EQ[o.k]?.[0]||o.k}
function akDo(a){
  if(a==='tend')return akTraceEnd();if(a==='addend')return akSetMode('sel');
  if(a.startsWith('tr:'))return akTraceStart(a.slice(3));
  if(a.startsWith('rot:')){akPush();akSel.forEach(id=>{const o=akObjById(id);if(o&&AK_EQ[o.k])o.r=((o.r||0)+ +a.slice(4)+360)%360});akRender();return}
  if(a==='dup')return akDup();if(a==='del')return akDel();
}
function akDup(){if(!akSel.size)return;akPush();const ns=new Set();akSel.forEach(id=>{const o=akObjById(id);if(!o)return;const c=JSON.parse(JSON.stringify(o));c.id=akId();c.x=akR(c.x+2);c.y=akR(c.y+2);if(c.k==='fl'){c.x2=akR(c.x2+2);c.y2=akR(c.y2+2)}if(c.mv)c.mv=[];if(c.k==='j')c.n=akNextNum(c.tm),delete c.jid;AD.objs.push(c);ns.add(c.id)});akSel=ns;akRender();akPanels()}
function akDel(){if(!akSel.size)return;akPush();AD.objs=AD.objs.filter(o=>!akSel.has(o.id));akSel.clear();akRender();akPanels()}

/* panneau latéral */
function akPanels(){
  akSeqChips();akCtx();
  const p=document.querySelector(`[data-akp="${akTab}"]`);if(!p)return;
  if(akTab==='terrain')akPTerrain();if(akTab==='sel')akPSel();if(akTab==='anim')akPAnim();if(akTab==='cols')akPCols();if(akTab==='list')akPList();
  const n=akQ('akSelN');if(n)n.textContent=akSel.size?` (${akSel.size})`:'';
}
function akPTerrain(){
  const t=AD.ter,F=AK_FMT[t.f];
  akQ('akFmt').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.f===t.f)));
  akQ('akVue').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===t.vue)));
  akQ('akOr').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.o===akOr)));
  akQ('akVueW').hidden=!!F.free;akQ('akFreeW').hidden=!F.free;
  if(F.free){if(document.activeElement!==akQ('akL'))akQ('akL').value=t.L;if(document.activeElement!==akQ('akW'))akQ('akW').value=t.W}
  const canForm=!F.free&&t.vue!=='quart';akQ('akCompW').hidden=!canForm;
  if(canForm){['akFormA','akFormB'].forEach(id=>{const s=akQ(id),v=s.value;s.innerHTML=`<option value="">Choisir…</option>`+F.forms.map(f=>`<option${f===v?' selected':''}>${f}</option>`).join('')});
    const ms=CO.S.matchs.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    akQ('akMatch').innerHTML=`<option value="">Choisir un match…</option>`+ms.map(m=>`<option value="${akE(m.id)}">${akE(CO.fmtD(m.date))} · ${akE(m.groupe)} · ${akE(m.adv)}</option>`).join('');akQ('akMatchW').hidden=!ms.length}
}
function akPSel(){
  const box=akQ('akSelBox');if(!akSel.size){box.innerHTML='<p class="mut" style="margin:0">Touche un élément du terrain pour le régler ici.</p>';return}
  if(akSel.size>1){box.innerHTML=`<p style="margin:0 0 10px">${akSel.size} éléments sélectionnés. Glisse-les ensemble sur le terrain : leurs tracés suivent.</p><div class="acts"><button class="sm" data-akdo="dup">Dupliquer</button><button class="sm danger" data-akdo="del">Supprimer</button></div>`;return}
  const o=akObjById([...akSel][0]);let h=`<h4 class="ak-h">${akE(akLabel(o))}</h4>`;
  const sw=(cur,def)=>`<div class="ak-sw" role="group" aria-label="Couleur">${AK_SWATCH.map(c=>`<button type="button" data-akc="${c}" style="background:${c}" aria-label="Couleur ${c}" aria-pressed="${(cur||def)===c}"></button>`).join('')}</div>`;
  if(o.k==='j'){
    const J=CO.S.joueurs.slice().sort((a,b)=>String(a.groupe).localeCompare(String(b.groupe))||a.nom.localeCompare(b.nom,'fr'));
    h+=`<div class="row"><div><label for="akPTm">Équipe</label><select id="akPTm" data-akf="tm">${Object.entries(AK_TEAMS).filter(([k])=>AK_PTEAMS[akProf].includes(k)||k===o.tm).map(([k,v])=>`<option value="${k}"${k===o.tm?' selected':''}>${v}</option>`).join('')}</select></div><div style="flex:0 1 90px"><label for="akPN">Numéro</label><input id="akPN" data-akf="n" maxlength="3" value="${akE(o.n)}"></div></div>
    <div class="row" style="margin-top:8px"><div><label for="akPJ">Joueur de l'effectif</label><select id="akPJ" data-akf="jid"><option value="">—</option>${J.map(j=>`<option value="${akE(j.id)}"${j.id===o.jid?' selected':''}>${akE(j.groupe)} · ${akE(j.nom)}</option>`).join('')}</select></div><div><label for="akPL">Étiquette</label><input id="akPL" data-akf="lab" maxlength="24" value="${akE(o.lab||'')}" placeholder="Ex. Piston"></div></div>
    <p class="mut" style="margin:6px 0 0">Le nom d'un joueur de l'effectif s'affiche sous le pion mais n'est jamais partagé.</p>`}
  if(AK_EQ[o.k]){h+=`<label>Couleur</label>${sw(o.c,AK_EQ[o.k][1])}`;if(['minibut','but','echelle','haie'].includes(o.k))h+=`<div class="row" style="margin-top:8px"><div><label for="akPW">Largeur (m)</label><input id="akPW" type="number" step=".5" min=".5" max="40" data-akf="w" value="${o.w||(o.k==='but'?(AK_FMT[AD.ter.f].goal||5):o.k==='echelle'?4:o.k==='haie'?1:2)}"></div><div><label>Orientation</label><div class="acts"><button class="sm" data-akdo="rot:-45">⟲ 45°</button><button class="sm" data-akdo="rot:45">⟳ 45°</button></div></div></div>`}
  if(o.k==='zone')h+=`${akProf==='ent'?`<label for="akPZ">Nom de l'atelier</label><input id="akPZ" data-akf="lab" maxlength="40" value="${akE(o.lab||'')}">`:''}<p class="mut" style="margin:0">Les dimensions sont en mètres, à l'échelle du terrain.</p><div class="row" style="margin-top:8px"><div><label for="akPZw">Longueur (m)</label><input id="akPZw" type="number" min="1" step=".5" data-akf="w" value="${o.w}"></div><div><label for="akPZh">Largeur (m)</label><input id="akPZh" type="number" min="1" step=".5" data-akf="h" value="${o.h}"></div></div><label style="margin-top:8px">Couleur de la zone</label>${sw(o.c,'#ffffff')}<label class="chk"><input type="checkbox" data-akf="dash"${o.dash===false?'':' checked'}> Bord en pointillés</label>`;
  if(o.k==='txt')h+=`<label for="akPT">Texte</label><input id="akPT" data-akf="txt" maxlength="80" value="${akE(o.txt)}"><label for="akPS" style="margin-top:8px">Taille</label><input id="akPS" type="range" min="12" max="48" data-akf="sz" value="${o.sz||22}"><label>Couleur</label>${sw(o.c,'#ffffff')}`;
  if(o.k==='fl')h+=`<label for="akPF">Type de flèche</label><select id="akPF" data-akf="t">${['course','conduite','passe','tir'].map(t=>`<option value="${t}"${t===o.t?' selected':''}>${AK_TR[t]}</option>`).join('')}</select><p class="mut" style="margin:6px 0 0">Flèche fixe (pas animée). Glisse le rond jaune pour régler la pointe.</p>`;
  if(o.k==='j'||o.k==='ball'){const m=o.mv.find(m=>m.seq===akSeq);
    h+=`<h4 class="ak-h" style="margin-top:14px">Séquence ${akSeq}</h4>`;
    if(m)h+=`<div class="row"><div><label for="akPMt">Type</label><select id="akPMt" data-akm="t">${(o.k==='j'?['course','conduite']:['passe','tir']).map(t=>`<option value="${t}"${t===m.t?' selected':''}>${AK_TR[t]}</option>`).join('')}</select></div><div><label for="akPMd">Départ après (s)</label><input id="akPMd" type="number" min="0" step=".1" data-akm="d" value="${m.d}"></div><div><label for="akPMu">Durée (s)</label><input id="akPMu" type="number" min=".2" step=".1" data-akm="dur" value="${m.dur}"></div></div>
      <p class="mut" style="margin:6px 0 8px">Glisse les ronds blancs pour déplacer un point, les losanges jaunes pour arrondir. Double-clic pour supprimer un point ou redresser.</p><div class="acts"><button class="sm" data-akdo="tr:${m.t}">Retracer</button><button class="sm danger ghost" data-akdo="mvdel">Supprimer le tracé</button></div>`;
    else h+=`<div class="acts">${o.k==='j'?'<button class="sm pri" data-akdo="tr:course">Tracer une course</button><button class="sm" data-akdo="tr:conduite">Tracer une conduite</button>':'<button class="sm pri" data-akdo="tr:passe">Tracer une passe</button><button class="sm" data-akdo="tr:tir">Tracer un tir</button>'}</div>${o.k==='j'?'<p class="mut" style="margin:6px 0 0">En conduite, le ballon proche du joueur le suit pendant l’animation.</p>':''}`}
  h+=`<div class="acts" style="margin-top:12px"><button class="sm" data-akdo="dup">Dupliquer</button><button class="sm danger" data-akdo="del">Supprimer</button></div>`;
  box.innerHTML=h;
}
function akPAnim(){
  const sc=akSched(AD),k=Math.min(akSeq,sc.n),L=sc.legs[k],box=akQ('akTl');
  const max=Math.max(3,...L.map(l=>l.e));akTlMax=max;
  box.innerHTML=L.length?`<div class="ak-tlr"><span></span><div>${Array.from({length:Math.floor(max)+1},(_,i)=>`<i style="left:${i/max*100}%">${i}s</i>`).join('')}</div></div>`+L.map(l=>`<div class="ak-tlrow"><span>${akE(akLabel(l.o))}</span><div class="ak-tltr"><b data-akbar="${akE(l.o.id)}" style="left:${l.s/max*100}%;width:${Math.max(2,(l.e-l.s)/max*100)}%;background:${l.o.k==='ball'?'#ffe14d':(AD.cols[l.o.tm]||'#c0221b')};color:${l.o.k==='ball'?'#111':akInk(AD.cols[l.o.tm]||'#c0221b')}">${AK_TR[l.m.t]}<i data-akres></i></b></div></div>`).join('')
    :`<p class="mut" style="margin:0">Aucun tracé dans la séquence ${k}. Sélectionne un joueur ou le ballon, puis « Course » ou « Passe ».</p>`;
  akQ('akSeqInfo').textContent=`Séquence ${k} sur ${sc.n} · ${(sc.T[k+1]-sc.T[k]).toFixed(1).replace('.',',')} s · animation totale ${sc.total.toFixed(1).replace('.',',')} s`;
}
let akTlMax=3,akTlDrag=null;
function akPCols(){const b=akQ('akColBox');if(b.contains(document.activeElement))return;b.innerHTML=Object.entries(AK_TEAMS).filter(([k])=>AK_PTEAMS[akProf].includes(k)).map(([k,v])=>`<label class="ak-col"><input type="color" data-akcol="${k}" value="${AD.cols[k]}"><span>${v}</span></label>`).join('')}
function akPList(){
  akQ('akName').value=document.activeElement===akQ('akName')?akQ('akName').value:(AD.nom||'');
  if(document.activeElement!==akQ('akDos'))akQ('akDos').value=AD.dossier||'';akQ('akType').value=[...akQ('akType').options].some(o=>o.value===AD.type)?AD.type:akQ('akType').options[0].value;
  const L=CO.S.tactiques.map(t=>({t,d:akNorm(t)})).filter(x=>akProfType(x.d));const f=akQ('akFilt').value;
  const dos=[...new Set(L.map(x=>x.d.dossier).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'));
  akQ('akDosL').innerHTML=dos.map(d=>`<option value="${akE(d)}">`).join('');
  const groups=[...dos,''];const it=L.filter(x=>!f||x.d.type===f).sort((a,b)=>(b.t.maj||0)-(a.t.maj||0));
  akQ('akList').innerHTML=it.length?groups.map(g=>{const I=it.filter(x=>(x.d.dossier||'')===g);if(!I.length)return'';
    return`<details class="ak-dos" open><summary>${g?'📁 '+akE(g):'Sans dossier'} <span class="mut">${I.length}</span></summary>${I.map(({t,d})=>`<div class="ak-item${t.id===akEditId?' on':''}"><button class="ak-th" data-akopen="${akE(t.id)}" aria-label="Ouvrir ${akE(d.nom)}">${akMini(d,'ak-mini')}</button><div><b>${akE(d.nom||'Sans nom')}</b><div class="mut">${AK_TYPES[d.type]} · ${AK_FMT[d.ter.f].lab}${d.nseq>1?' · '+d.nseq+' séquences':''}</div><div class="acts"><button class="sm pri" data-akopen="${akE(t.id)}">Ouvrir</button>${CO.shareBtn('tactiques',t.id)}<button class="sm" data-akexp="${akE(t.id)}">Fichier</button><button class="sm danger ghost" data-del="tactiques|${akE(t.id)}">✕</button></div></div></div>`).join('')}</details>`}).join('')
    :`<div class="empty">${L.length?'Aucun schéma de ce type.':'Aucun schéma enregistré pour l’instant.'}</div>`;
}
function renderTac(){if(akTab==='list')akPList();if(akTab==='terrain')akPTerrain()}

/* ----- deux ardoises : tactique (2 équipes, zones sans texte) et entraînement (tout le matériel) ----- */
function akProfile(p){
  if(p===akProf)return;akStop(true);if(akTrace)akTraceEnd();
  AKP[akProf]={AD,akEditId,akHist,akFut,akSeq,akDirty,nom:akQ('akName').value,dos:akQ('akDos').value,link:akLink};
  akProf=p;const st=AKP[p];akSel.clear();
  if(st){AD=st.AD;akEditId=st.akEditId;akHist=st.akHist;akFut=st.akFut;akSeq=st.akSeq;akLink=st.link||null;akQ('akName').value=st.nom||'';akQ('akDos').value=st.dos||''}
  else{AD=p==='ent'?{...akNew('libre'),type:'exercice'}:akNew('11');akEditId=null;akHist=[];akFut=[];akSeq=1;akLink=null;akQ('akName').value='';akQ('akDos').value=''}
  akSetMode('sel');akSetDirty(st?st.akDirty:false);akApplyProf();akLinkBar();akTabSet('terrain');
}
function akApplyProf(){
  const ent=akProf==='ent';
  document.querySelectorAll('#v-ardoise [data-ent]').forEach(b=>b.hidden=!ent);document.querySelectorAll('#v-ardoise [data-tac]').forEach(b=>b.hidden=ent);
  akQ('akType').innerHTML=ent?'<option value="exercice">Exercice</option><option value="seance">Plan de séance</option>':'<option value="tactique">Tactique</option>';
  akQ('akTypeW').hidden=!ent;akQ('akFiltW').hidden=!ent;
  akQ('akSvg').setAttribute('aria-label',ent?'Terrain de l’ardoise d’entraînement':'Terrain de l’ardoise tactique');
}
const akProfType=d=>akProf==='ent'?d.type!=='tactique':d.type==='tactique';

/* ----- chargement / enregistrement ----- */
function akLoad(doc,id){akStop(true);AD=akNorm(doc);akEditId=id||null;akSeq=1;akSel.clear();akHist=[];akFut=[];akSetMode('sel');akSetDirty(false);akRender();akPanels()}
function akNewDoc(){const t=AD.ter;akLoad({...akNew(t.f,t.vue),ter:{...t},type:akLink?.type||(akProf==='ent'?'exercice':'tactique')});akQ('akName').value=''}
async function akSave(copy){
  const nom=akQ('akName').value.trim();if(!nom){akTabSet('list');akQ('akName').focus();CO.toast('Donne un nom au schéma');return null}
  AD.nom=nom.slice(0,80);AD.dossier=akQ('akDos').value.trim().slice(0,60);AD.type=akQ('akType').value||(akProf==='ent'?'exercice':'tactique');
  const id=(!copy&&akEditId)||CO.uid();const doc=akNorm(AD);
  if(await CO.save('tactiques',id,doc)){akEditId=id;akSetDirty(false);CO.toast(copy?'Copie enregistrée':'Schéma enregistré');if(akLink)akLinkBack(id);return id}return null;
}
/* lien avec un exercice ou une séance en cours de création */
function akOpenFor(link){akProfile('ent');akLink=link;location.hash='#conception';
  if(link.id&&CO.S.tactiques.some(t=>t.id===link.id))akLoad(CO.S.tactiques.find(t=>t.id===link.id),link.id);
  else{akLoad({...akNew(link.f||'libre'),type:link.type,nom:link.nom||''});}
  akQ('akName').value=AD.nom||link.nom||'';akQ('akType').value=link.type;akLinkBar()}
function akLinkBar(){const b=akQ('akLink');if(!b)return;b.hidden=!akLink;if(akLink)b.innerHTML=`<span>${akLink.type==='seance'?'Plan d’ensemble de la séance':'Schéma de l’exercice'}${akLink.nom?' « '+akE(akLink.nom)+' »':''} : enregistre-le pour l’y attacher.</span><button class="sm pri" data-akdo2="save">Enregistrer et revenir</button><button class="sm ghost" data-akdo2="cancel">Annuler</button>`}
function akLinkBack(id){const l=akLink;akLink=null;akLinkBar();if(l&&typeof l.done==='function')l.done(id)}

/* ----- export : image, vidéo, fichier ----- */
async function akSaveFile(name,blob){
  try{const dl=window.claude&&await Promise.race([window.claude.use('downloads'),new Promise(r=>setTimeout(()=>r(null),1500))]);if(dl){await dl.save({filename:name,data:blob});return true}}catch(e){if(e?.code==='declined')return false}
  try{const f=new File([blob],name,{type:blob.type});if(navigator.canShare&&navigator.canShare({files:[f]})&&/iPhone|iPad|Android/i.test(navigator.userAgent)){await navigator.share({files:[f],title:name});return true}}catch(e){if(e?.name==='AbortError')return false}
  const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3000);return true;
}
const akFname=(ext)=>(AD.nom||'schema').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-|-$/g,'').slice(0,60)+'.'+ext;
function akSvgString(inner,V,title){return`<svg xmlns="http://www.w3.org/2000/svg" width="${V.w}" height="${V.h+(title?44:0)}" viewBox="0 ${title?-44:0} ${V.w} ${V.h+(title?44:0)}">${title?`<rect y="-44" width="${V.w}" height="44" fill="#0d2a4c"/><text x="14" y="-15" font-family="Barlow Condensed,Arial Narrow,sans-serif" font-weight="700" font-size="24" fill="#fff">${akE(title)}</text>`:''}${inner}</svg>`}
function akToImg(str){return new Promise((ok,ko)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=ko;i.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(str)})}
async function akExportPng(){
  const m=akMarkup(AD,{orient:akOr,seq:'all',name:akNameOf});const str=akSvgString(m.svg,m.V,AD.nom);
  const img=await akToImg(str),k=1.6,c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);const g=c.getContext('2d');g.drawImage(img,0,0,c.width,c.height);
  const blob=await new Promise(r=>c.toBlob(r,'image/png'));if(blob&&await akSaveFile(akFname('png'),blob))CO.toast('Image prête');
}
async function akExportVideo(){
  if(akVideo)return;const sc=akSched(AD);if(sc.total<=0){CO.toast('Trace d’abord des déplacements à animer.');return}
  const types=['video/mp4;codecs=avc1','video/mp4','video/webm;codecs=vp9','video/webm'],type=window.MediaRecorder&&types.find(t=>MediaRecorder.isTypeSupported(t));
  if(!type){CO.toast('Ton navigateur ne sait pas enregistrer de vidéo.');return}
  akVideo=true;const btn=akQ('akVid');if(btn){btn.disabled=true;btn.textContent='Vidéo en cours…'}
  try{
    const V=akView(AD,akOr),k=1.28,c=document.createElement('canvas');c.width=Math.round(V.w*k/2)*2;c.height=Math.round((V.h+44)*k/2)*2;const g=c.getContext('2d');
    const rec=new MediaRecorder(c.captureStream(30),{mimeType:type,videoBitsPerSecond:4e6}),chunks=[];rec.ondataavailable=e=>e.data.size&&chunks.push(e.data);
    const draw=async pos=>{const m=akMarkup(AD,{orient:akOr,seq:1,pos,sc,name:akNameOf,lines:false,ballLines:false});const img=await akToImg(akSvgString(m.svg,m.V,AD.nom));g.drawImage(img,0,0,c.width,c.height)};
    await draw(sc.st[1]);rec.start(200);const t0=performance.now(),hold=.7;
    await new Promise(done=>{const step=async()=>{const t=(performance.now()-t0)/1000-hold;if(t>sc.total+1){done();return}await draw(t<0?sc.st[1]:akPosAt(AD,sc,Math.min(t,sc.total)));requestAnimationFrame(step)};step()});
    await new Promise(r=>{rec.onstop=r;rec.stop()});
    const blob=new Blob(chunks,{type:type.split(';')[0]});if(await akSaveFile(akFname(type.includes('mp4')?'mp4':'webm'),blob))CO.toast('Vidéo prête');
  }catch(e){CO.toast('Vidéo impossible ('+(e.message||'erreur')+')')}
  akVideo=false;if(btn){btn.disabled=false;btn.textContent='Vidéo'}
}

/* ================= BRANCHEMENT ================= */
function initArdoise(ctx){
  if(ctx)CO={...CO,...ctx};
  akOr=localStorage.getItem('co-ak-or')||(innerWidth<760?'v':'h');
  const svg=akSvg();
  svg.addEventListener('pointerdown',akDown);svg.addEventListener('pointermove',akMove);svg.addEventListener('pointerup',akUp);svg.addEventListener('pointercancel',akUp);
  svg.addEventListener('pointerleave',()=>{if(akMode==='trace'){akHover=null;akRender()}});
  svg.addEventListener('dblclick',e=>{if(akMode==='trace'){e.preventDefault();const o=akObjById(akTrace?.id),m=o?.mv.find(m=>m.seq===akTrace.seq);if(m&&m.path.length>1&&akDist(m.path[m.path.length-1],m.path[m.path.length-2])<1.5){m.path.pop();m.bends.pop()}akTraceEnd()}});
  const root=document.getElementById('v-ardoise');
  root.addEventListener('click',e=>{const b=e.target.closest('button,[data-akopen]');if(!b)return;
    if(b.dataset.akdo){akDo(b.dataset.akdo==='mvdel'?'':b.dataset.akdo);if(b.dataset.akdo==='mvdel'){const o=akObjById([...akSel][0]);if(o){akPush();o.mv=o.mv.filter(m=>m.seq!==akSeq);akRender();akPanels()}}return}
    if(b.dataset.akdo2==='save')return akSave(false);if(b.dataset.akdo2==='cancel'){akLink=null;akLinkBar();history.back();return}
    if(b.dataset.aktab)return akTabSet(b.dataset.aktab);
    if(b.dataset.akseq)return b.dataset.akseq==='+'?akSeqAdd():akSeqGo(+b.dataset.akseq);
    if(b.dataset.akadd){const k=b.dataset.akadd;if(akMode==='add'&&akAddK===k)akSetMode('sel');else{akSel.clear();akSetMode('add',k);akRender()}return}
    if(b.dataset.akc){akPush();akSel.forEach(id=>{const o=akObjById(id);if(o)o.c=b.dataset.akc});akRender();akPanels();return}
    if(b.dataset.f){const f=b.dataset.f;if(f===AD.ter.f)return;akPush();const F=AK_FMT[f];AD.ter={f,vue:F.free?'full':(AD.ter.vue||'full'),L:F.free?AD.ter.L&&AK_FMT[AD.ter.f].free?AD.ter.L:F.L:F.L,W:F.free?AD.ter.W&&AK_FMT[AD.ter.f].free?AD.ter.W:F.W:F.W};akRender();akPanels();return}
    if(b.dataset.v){akPush();AD.ter.vue=b.dataset.v;akRender();akPanels();return}
    if(b.dataset.o){akOr=b.dataset.o;localStorage.setItem('co-ak-or',akOr);akRender();akPanels();return}
    if(b.dataset.akopen){const t=CO.S.tactiques.find(x=>x.id===b.dataset.akopen);if(t){if(akDirty&&!confirm('Le schéma en cours n’est pas enregistré. L’abandonner ?'))return;akLoad(t,t.id);akTabSet('terrain');akSvg().scrollIntoView({behavior:'smooth',block:'center'})}return}
    if(b.dataset.akexp){const t=CO.S.tactiques.find(x=>x.id===b.dataset.akexp);if(t){const d=akClean(t);akSaveFile((d.nom||'schema').replace(/[^\w-]+/g,'-')+'.json',new Blob([JSON.stringify(d,null,1)],{type:'application/json'}))}return}
    const id=b.id;
    if(id==='akUndo')return akUndo();if(id==='akRedo')return akRedo();if(id==='akPlay')return akPlay();if(id==='akReset')return akStop();
    if(id==='akPng')return akExportPng();if(id==='akVid')return akExportVideo();
    if(id==='akSave')return akSave(false);if(id==='akSaveCopy')return akSave(true);
    if(id==='akNew'){if(akDirty&&!confirm('Le schéma en cours n’est pas enregistré. L’abandonner ?'))return;akLink=null;akLinkBar();akEditId=null;akNewDoc();return}
    if(id==='akPlaceA'||id==='akPlaceB'){const f=akQ(id==='akPlaceA'?'akFormA':'akFormB').value||AK_FMT[AD.ter.f].forms[0];if(f)akPlace(id==='akPlaceA'?'A':'B',f);return}
    if(id==='akSeqDel')return akSeqDel();
    if(id==='akClear'){if(!b.dataset.armed){b.dataset.armed=1;b.textContent='Confirmer ?';setTimeout(()=>{delete b.dataset.armed;b.textContent='Vider le terrain'},3000);return}delete b.dataset.armed;b.textContent='Vider le terrain';akPush();AD.objs=[];AD.nseq=1;akSeq=1;akSel.clear();akRender();akPanels();return}
    if(id==='akColReset'){akPush();AD.cols={...AK_COL};akPCols();akRender();return}
    if(id==='akImp')return akQ('akFile').click();
  });
  root.addEventListener('change',e=>{const t=e.target;
    if(t.id==='akMatch'&&t.value){akPlaceMatch(t.value);t.value='';return}
    if(t.id==='akFormA'||t.id==='akFormB'){if(t.value)akPlace(t.id==='akFormA'?'A':'B',t.value);return}
    if(t.id==='akFrom')return;
    if(t.id==='akSpeed'){akSpeed=+t.value||1;return}
    if(t.id==='akShowL'){akLines=t.checked;akRender();return}if(t.id==='akShowB'){akBallLines=t.checked;akRender();return}
    if(t.id==='akFilt')return akPList();
    if(t.id==='akFile'){const f=t.files?.[0];if(!f)return;f.text().then(async txt=>{try{const raw=JSON.parse(txt),list=Array.isArray(raw)?raw:[raw];let n=0;for(const r of list){const d=akNorm(r);if(!d.objs.length)continue;d.nom=d.nom||f.name.replace(/\.json$/i,'');d.dossier=d.dossier||akQ('akDos').value.trim();if(await CO.save('tactiques',CO.uid(),d))n++}CO.toast(n?`${n} schéma${n>1?'s':''} importé${n>1?'s':''}`:'Ce fichier ne contient pas de schéma reconnu')}catch(e){CO.toast('Fichier illisible')}t.value=''});return}
    if(t.dataset.akf==='dash'){akPush();const o=akObjById([...akSel][0]);if(o){o.dash=t.checked;akRender()}return}
    if(t.dataset.akf==='jid'||t.dataset.akf==='tm'||t.dataset.akm==='t'){akField(t);akPanels()}
  });
  root.addEventListener('input',e=>{const t=e.target;
    if(t.dataset.akcol){if(!akColPushed){akPush();akColPushed=true;setTimeout(()=>akColPushed=false,800)}AD.cols[t.dataset.akcol]=t.value;akRender();return}
    if(t.id==='akL'||t.id==='akW'){const v=+t.value;if(!(v>=5&&v<=120))return;akPush();AD.ter[t.id==='akL'?'L':'W']=Math.min(t.id==='akW'?90:120,v);akRender();return}
    if(t.dataset.akf&&t.dataset.akf!=='jid'&&t.dataset.akf!=='tm'&&t.dataset.akf!=='dash')akField(t);
    if(t.dataset.akm&&t.dataset.akm!=='t')akField(t);
    if(t.id==='akName'||t.id==='akDos')akSetDirty(true);
  });
  // chronologie : glisser un bloc pour décaler son départ, son bord droit pour changer la durée
  root.addEventListener('pointerdown',e=>{const b=e.target.closest('[data-akbar]');if(!b)return;const o=akObjById(b.dataset.akbar),m=o?.mv.find(m=>m.seq===akSeq);if(!m)return;
    const tr=b.parentElement.getBoundingClientRect();akPush();akTlDrag={m,tr,res:!!e.target.closest('[data-akres]'),x0:e.clientX,d0:m.d,u0:m.dur};b.setPointerCapture(e.pointerId);e.preventDefault()});
  root.addEventListener('pointermove',e=>{const d=akTlDrag;if(!d)return;const ds=(e.clientX-d.x0)/d.tr.width*akTlMax;
    if(d.res){d.m.dur=akR(Math.max(.2,Math.round((d.u0+ds)*10)/10));d.m.manual=true}else d.m.d=akR(Math.max(0,Math.round((d.d0+ds)*10)/10));akPAnim();akRender()});
  root.addEventListener('pointerup',()=>{if(akTlDrag){akTlDrag=null;akPanels()}});
  document.addEventListener('keydown',e=>{
    if(!root.classList.contains('on'))return;const tag=document.activeElement?.tagName;if(/INPUT|TEXTAREA|SELECT/.test(tag))return;
    const mod=e.ctrlKey||e.metaKey;
    if(mod&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?akRedo():akUndo();return}
    if(mod&&e.key.toLowerCase()==='y'){e.preventDefault();akRedo();return}
    if(mod&&e.key.toLowerCase()==='d'){e.preventDefault();akDup();return}
    if(e.key==='Escape'){if(akMode==='trace')akTraceEnd();else if(akMode==='add')akSetMode('sel');else{akSel.clear();akRender();akPanels()}return}
    if(e.key==='Enter'&&akMode==='trace'){akTraceEnd();return}
    if((e.key==='Delete'||e.key==='Backspace')&&akSel.size){e.preventDefault();akDel();return}
    if(akSel.size&&e.key.startsWith('Arrow')){e.preventDefault();akPush();const st=e.shiftKey?2:.5;const v={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      const q=AKV.M({x:AKV.S({x:0,y:0}).x+v[0]*st*AKV.s,y:AKV.S({x:0,y:0}).y+v[1]*st*AKV.s});akShift(q.x,q.y);akRender()}
  });
  let rz=null;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{if(root.classList.contains('on')&&!akAnim)akRender()},120)});
  akApplyProf();akSeqChips();akTabSet('terrain');akRender();akPanels();
}
let akColPushed=false;
function akField(t){
  const o=akObjById([...akSel][0]);if(!o)return;
  if(!akFieldPushed){akPush();akFieldPushed=true;setTimeout(()=>akFieldPushed=false,900)}
  if(t.dataset.akm){const m=o.mv?.find(m=>m.seq===akSeq);if(!m)return;const k=t.dataset.akm;if(k==='t')m.t=t.value;else{const v=+t.value;if(!Number.isFinite(v))return;if(k==='d')m.d=akR(Math.max(0,v));else{m.dur=akR(Math.max(.2,v));m.manual=true}}akRender();if(akTab==='anim')akPAnim();akCtx();return}
  const k=t.dataset.akf;let v=t.value;
  if(k==='w'||k==='h'||k==='sz'){v=+v;if(!(v>0))return;o[k]=akR(v)}else if(k==='jid'){if(v)o.jid=v;else delete o.jid}else if(k==='lab'){if(v.trim())o.lab=v.slice(0,40);else delete o.lab}else o[k]=String(v).slice(0,k==='txt'?80:3);
  if(k==='tm'&&/^G/.test(v))o.n='1';
  akRender();akCtx();
}
let akFieldPushed=false;
