"use strict";
const $ = s => document.querySelector(s);
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;

/* h("p.name", {attrs}, ...children): every string becomes text, so scraped content can never become markup */
function h(tag, at, ...kids){
  const [t, ...c] = tag.split("."), e = document.createElement(t);
  if (c.length) e.className = c.join(" ");
  for (const k in at || {}) k.startsWith("on") ? e.addEventListener(k.slice(2), at[k]) : k === "style" ? e.style.cssText = at[k] : at[k] != null && e.setAttribute(k, at[k]);
  e.append(...kids.flat(Infinity).filter(x => x != null)); return e;
}
const ICON = {
  flow:"M2 4h4v4H2zM10 8h4v4h-4zM6 6h2v4h2", video:"M2 4h8v8H2zM10 7l4-2v6l-4-2", talk:"M2 3h12v8H7l-3 3v-3H2z", page:"M4 2h5l3 3v9H4zM6.5 8h3M6.5 11h3",
  grid:"M2 3h12v10H2zM2 7h12M7 3v10", text:"M3 4h10M8 4v9", hash:"M6 3L5 13M11 3l-1 10M3 6.5h10.5M2.5 10H13", tag:"M2 8l6-6h6v6l-6 6z", clock:"M8 2a6 6 0 100 12A6 6 0 008 2M8 5v3.3l2 1.3", image:"M2 3h12v10H2zM3 12l4-4 3 3 2-2 2 2",
  check:"M3 8.5l3.2 3L13 4.5", warn:"M8 3v6M8 12.4v.1", down:"M8 2v8M4.5 7L8 10.5 11.5 7M3 14h10", back:"M10 3L5 8l5 5", find:"M7 2.5a4.5 4.5 0 100 9 4.5 4.5 0 000-9M10.5 10.5L14 14", again:"M13 8a5 5 0 11-1.6-3.7M13 2v3h-3", close:"M4 4l8 8M12 4l-8 8", sort:"M5 3v10M2.5 10.5L5 13l2.5-2.5M11 13V3M8.5 5.5L11 3l2.5 2.5", star:"M8 2l1.8 4 4.2.4-3.2 2.8 1 4.3L8 11.2l-3.8 2.3 1-4.3L2 6.4 6.2 6z", pen:"M3 13l.8-3L11 2.8 13.2 5 6 12.2z"};
function ic(n){ const s = document.createElementNS("http://www.w3.org/2000/svg","svg"), p = document.createElementNS(s.namespaceURI,"path"); s.setAttribute("viewBox","0 0 16 16"); s.setAttribute("class","ic"); s.setAttribute("aria-hidden","true"); p.setAttribute("d",ICON[n]); s.append(p); return s; }
const big = n => n >= 1e6 ? (n/1e6).toFixed(n >= 1e7 ? 0 : 1) + "M" : n >= 1e3 ? Math.round(n/1e3) + "K" : String(n);
const day = s => new Date(s.replace(" ","T")).toLocaleDateString("en-GB",{day:"numeric",month:"short"});
const times = n => (n >= 10 ? Math.round(n).toLocaleString("en") : n) + "\u00d7";
const clock = s => Math.floor(s/60) + ":" + String(Math.floor(s%60)).padStart(2,"0");
const TONE = {Hook:7,Problem:1,Tension:5,Story:0,Demo:6,Proof:2,Payoff:4,CTA:3};
const tag = (text, n, icon) => h("span.tag" + (n == null ? "" : ".t" + n), null, icon ? ic(icon) : null, text);
const pic = id => { const v = st.videos.get(id); return h("div.pic",null, v && v.cover ? h("img",{src:`/cover/${st.id}/${id}.jpg`, alt:""}) : null); };
const open = u => /^https:\/\/(www\.)?tiktok\.com\//.test(u || "") ? u : null;

/* ---- what is on screen ---- */
const STEPS = [
  {k:"scrape", name:"Scrape TikTok", on:"Apify", icon:"down", unit:"videos", about:"Pulls the most liked videos for your niche, with their subtitles"},
  {k:"rank", name:"Find outliers", on:"Python", icon:"star", unit:"outliers", about:"Divides views by followers. Videos with little or no speech are skipped"},
  {k:"listen", name:"Read comments", on:"Apify", icon:"talk", unit:"comments", about:"Reads what viewers said under each winner. Names are never saved"},
  {k:"write", name:"Write scripts", on:"Claude", icon:"pen", unit:"scripts", about:"Explains why each video worked, then writes a new script for your brand"},
  {k:"check", name:"Check the work", on:"Python", icon:"check", unit:"quotes real", about:"Every quote must exist in the source. Copied phrases and new numbers get flagged"}];
let st, token = 0, tab = "pipeline", view = {}, sort = {}, query = "", rows = new Map();
function reset(id){ token++; rows.clear(); st = {id, videos:new Map(), scripts:new Map(), winners:[], scores:{}, mute:new Set(), judged:false, talk:[], log:[], hook:{}, when:"", step:Object.fromEntries(STEPS.map(s => [s.k,{s:"idle",n:0}]))}; }
const wait = (ms, t) => new Promise((ok, no) => setTimeout(() => t === token ? ok() : no("stale"), calm ? 0 : ms));
const say = t => { st.say = t; const e = $("#say"); if (e) e.textContent = t; };
function step(k, s, n){ if (s) st.step[k].s = s; if (n != null) st.step[k].n = n; paint(); }

const TABS = {
  pipeline:{label:"Pipeline", icon:"flow", items:() => st.log, key:x => x.n, sig:() => "", card:logLine},
  map:{label:"Outlier map", icon:"star", count:() => st.winners.length, items:() => [...st.videos.values()], key:v => v.id, sig:v => `${st.judged}${st.winners.indexOf(v.id)}${st.scripts.has(v.id)}${st.videos.size}`, card:dot},
  videos:{label:"Videos", icon:"video", count:() => st.videos.size, views:[["All",() => true],["Outliers",v => st.winners.includes(v.id)],["Little speech",v => st.mute.has(v.id)]],
    items:() => [...st.videos.values()], key:v => v.id, sig:v => `${st.judged}${st.winners.indexOf(v.id)}`, find:v => v.caption, card:videoRow,
    sorts:{"Outliers first":(a,b) => (st.winners.includes(b.id) - st.winners.includes(a.id)) || (st.mute.has(a.id) - st.mute.has(b.id)) || (st.scores[b.id]||0) - (st.scores[a.id]||0), "Views":(a,b) => b.views-a.views, "Saves":(a,b) => b.saves-a.saves}},
  comments:{label:"Comments", icon:"talk", count:() => st.step.listen.n, views:[["All",() => true],["Used as proof",c => quoted(c)]], items:() => st.talk, key:c => c.key, sig:() => st.scripts.size + "", find:c => c.text, sorts:{"Most liked":(a,b) => b.likes-a.likes}, card:said},
  blueprints:{label:"Scripts", icon:"page", count:() => st.scripts.size, items:() => st.winners, key:id => id, sig:id => String(st.scripts.has(id)) + (st.hook[id]||0), sorts:{"Outlier score":(a,b) => st.scores[b]-st.scores[a]}, card:scriptCard}
};
const quoted = c => { const n = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim(); return [...st.scripts.entries()].some(([id,r]) => id === c.id && r.insights.some(x => x.verified && x.source === "comments" && n(c.text).includes(n(x.quote)))); };
function status(s){ return s === "ok" ? tag("Done",2,"check") : s === "run" ? h("span.tag.t5",null,h("i.spin"),"Running") : s === "fail" ? tag("Stopped",7,"warn") : tag("Waiting"); }

/* ---- one thing on each screen ---- */
const short = v => (v && v.caption || "No caption").replace(/\s+/g," ");
function note(step, what, text){ st.log.push({n:st.log.length, step, what, text}); }
function logLine(x){ const s = STEPS.findIndex(s => s.k === x.step); return h("div.say1",null,h("b",{style:`--c:${["#8fb0ff","#ffd21f","#92e7f8","#ffc49b","#7df0bd"][s]}`},["scrape","rank","listen","write","check"][s]),h("i.num",null,x.what),h("span",null,x.text)); }
const reach = v => Math.max(v.followers, 1000);
function scale(){                        // log axes, padded around whatever this run found
  const vs = [...st.videos.values()], L = Math.log10, xs = vs.map(v => L(reach(v))), ys = vs.map(v => L(Math.max(v.views,1)));
  let a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys); if (b-a < 1) b = a+1; if (d-c < .6) d = c+.6;
  a -= (b-a)*.1; b += (b-a)*.09; c -= (d-c)*.17; d += (d-c)*.17;
  return {a,b,c,d, x:n => (L(n)-a)/(b-a)*100, y:n => 100-(L(n)-c)/(d-c)*100};
}
function places(){                       // nudge overlapping thumbnails apart by a few pixels
  const k = scale(), box = $("#main").getBoundingClientRect(), W = Math.max(640,box.width-52), H = Math.max(460,innerHeight-108), p = [...st.videos.values()].map(v => ({id:v.id, x:k.x(reach(v))/100*W, y:k.y(v.views)/100*H}));
  for (let n = 0; n < 60; n++) for (let i = 0; i < p.length; i++) for (let j = 0; j < i; j++){ const dx = p[i].x-p[j].x || .1, dy = p[i].y-p[j].y || .1, r = Math.hypot(dx,dy), o = (54-r)/2; if (o > 0){ p[i].x += dx/r*o; p[i].y += dy/r*o; p[j].x -= dx/r*o; p[j].y -= dy/r*o; } }
  return new Map(p.map(q => [q.id,{x:Math.min(97,Math.max(4,q.x/W*100)), y:Math.min(91,Math.max(8,q.y/H*100))}]));
}
let spot = new Map();
function dot(v, i){
  const q = spot.get(v.id), w = st.winners.indexOf(v.id), win = w >= 0 && st.judged, why = win ? "Outlier" : !st.judged ? "Waiting for the line" : st.mute.has(v.id) ? "Little speech, so no script to learn from" : "Below the line";
  return h("button.dot" + (win ? ".win" : "") + (q.x > 66 ? ".left" : ""),{type:"button", style:`--x:${q.x}%;--y:${q.y}%;--i:${i};--w:${w}`, "data-id":v.id, "aria-label":`${short(v).slice(0,80)}. ${big(v.views)} views, ${big(v.followers)} followers. ${why}`, onclick:() => win && st.scripts.has(v.id) && paper(v.id)},
    pic(v.id), win ? h("u.num",null,times(st.scores[v.id])) : null,
    h("div.tip",null,h("b",null,`${big(v.views)} views, ${big(v.followers)} followers`),h("p.clip",null,short(v)),h("p",{style:"margin-top:8px;color:" + (win ? "var(--sun)" : "var(--soft)")},win && st.scripts.has(v.id) ? "Outlier. Click to open its script" : why)));
}
function chart(box){                     // axes, guide lines, and the line that sweeps up to the lowest winning score
  box.replaceChildren(); if (!st.videos.size) return;
  const k = scale(), NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS,"svg"), dy = m => Math.log10(m)/(k.d-k.c)*100; svg.setAttribute("viewBox","0 0 100 100"); svg.setAttribute("preserveAspectRatio","none"); svg.setAttribute("aria-hidden","true");
  const line = (m, cls) => { const l = document.createElementNS(NS,"line"), y = X => 100-(X+Math.log10(m)-k.c)/(k.d-k.c)*100; l.setAttribute("x1",0); l.setAttribute("x2",100); l.setAttribute("y1",y(k.a)); l.setAttribute("y2",y(k.b)); if (cls) l.setAttribute("class",cls); svg.append(l); return l; };
  [10,100,1000].forEach(m => { line(m); const X = Math.max(k.a, k.d-Math.log10(m)), fx = (X-k.a)/(k.b-k.a)*100, fy = 100-(X+Math.log10(m)-k.c)/(k.d-k.c)*100; if (fx < 94 && fy > -1 && fy < 90) box.append(h("span.ax.m",{style:`left:${fx}%;top:${Math.max(0,fy)}%`},m.toLocaleString("en") + "\u00d7")); });
  if (st.judged && st.winners.length){ const m = Math.min(...st.winners.map(w => st.scores[w])); line(m,"thr").style.setProperty("--from",dy(m)+"px"); }
  for (const n of [1e3,1e4,1e5,1e6,1e7]) { const f = k.x(n); if (f > 5 && f < 88) box.append(h("span.ax.x",{style:`left:${f}%`},big(n).replace(".0",""))); }
  for (const n of [1e4,1e5,3e5,1e6,3e6,1e7,3e7,1e8]) { const f = k.y(n); if (f > 5 && f < 88) box.append(h("span.ax.y",{style:`top:${f}%`},big(n).replace(".0","") + " views")); }
  box.append(h("span.ax",{style:"right:16px;bottom:12px"},"Followers \u2192"));
  if (st.judged) box.append(h("span.ax",{style:"right:16px;bottom:42px;width:224px;white-space:normal;text-align:right;color:var(--soft);line-height:1.4"},"Left of the line: far more views than followers. Grey dots there have little speech to learn from.")); box.prepend(svg);
}
function videoRow(v, i){
  const win = st.winners.includes(v.id), s = st.scores[v.id], top = Math.max(...Object.values(st.scores),10);
  return h("tr" + (win ? ".win" : st.judged ? ".dim" : ""),null,h("td",{style:"width:70px"},pic(v.id)),h("td",null,h("div.clip",{title:v.caption},v.caption || "No caption")),
    h("td",{style:"width:210px"},st.judged ? h("div.sig.num",null,h("span",null,times(s)),h("i",{style:`width:${Math.max(6,Math.log10(Math.max(s,1.1))/Math.log10(top)*100)}px`})) : ""),
    h("td",null,!st.judged ? tag("Waiting") : win ? tag("Outlier",5,"star") : st.mute.has(v.id) ? tag("Little speech") : tag("Below the line")),
    h("td.r.num",null,big(v.views)),h("td.r.num",null,big(v.followers)),h("td.r.num",null,big(v.saves)),h("td.r.num",null,clock(v.seconds||0)),h("td",null,open(v.url) ? h("a",{href:v.url,target:"_blank",rel:"noreferrer"},"Watch") : ""));
}
function said(c){ const p = quoted(c); return h("article.said" + (p ? ".proof" : ""),{style:`--s:${c.likes > 5000 ? 21 : c.likes > 500 ? 17.5 : 15}px`},h("p",null,c.text),h("footer",null,pic(c.id),h("span.num",null,big(c.likes) + " likes"),p ? tag("Used as proof",5,"check") : null)); }
const strip = list => h("div.beats",null,list.map(([b,n]) => h("div.t"+(TONE[b] ?? 3),{style:`flex:${n}`,title:b})));
function scriptCard(id){
  const r = st.scripts.get(id), p = pic(id); p.dataset.x = times(st.scores[id]);
  if (!r) return h("article.card",null,p,h("div",null,h("h3",null,"Writing\u2026"),h("q",null,short(st.videos.get(id)).slice(0,90))));
  const s = r.script, c = r.checks;
  return h("article.card",null,p,h("div",null,h("h3",null,s.title),h("q",null,s.hooks[st.hook[id]||0]),strip(s.lines.map(l => [l.beat,l.seconds])),h("p.clip",{style:"color:var(--soft);margin-top:13px;font-size:13.5px"},"For: " + r.audience.who),h("div.end1",null,h("button.open",{type:"button",onclick:() => paper(id)},"Open storyboard"),tag(clock(s.seconds),null,"clock"),tag(`${c.quotes_ok}/${c.quotes} quotes real`,c.quotes_ok === c.quotes ? 2 : 7,c.quotes_ok === c.quotes ? "check" : "warn"))));
}

function go(name){ if (tab !== name) { tab = name; query = ""; rows.clear(); $("#main").scrollTo(0,0); } paint(true); }
function paint(all){
  const T = TABS[tab], at = view[tab] || 0, main = $("#main"), fresh = main.dataset.tab !== tab;
  $("#tabs").replaceChildren(...Object.entries(TABS).map(([k,t]) => h("button",{type:"button",role:"tab",id:"tab-"+k,"aria-selected":String(k===tab),onclick:() => go(k)},ic(t.icon),t.label,t.count && t.count() ? h("small.num",null,String(t.count())) : null)));
  if (all || !$("#say")) {
    const names = Object.keys(T.sorts || {});
    $("#tools").replaceChildren(...[h("h1",null,T.label),
      T.views ? h("div.seg",{id:"views",role:"group","aria-label":"Show"},T.views.map((v,i) => h("button",{type:"button","aria-pressed":String(i===at),onclick:() => { view[tab] = i; rows.clear(); paint(true); }},v[0],h("span.num",null,"")))) : null,
      T.find ? h("label.find",null,ic("find"),h("input",{type:"text",placeholder:"Search","aria-label":"Search " + T.label.toLowerCase(),value:query,oninput:e => { query = e.target.value; paint(); }})) : null,
      names.length > 1 ? h("label.by",null,"Sort by",h("select",{onchange:e => { sort[tab] = e.target.value; rows.clear(); paint(); }},names.map(n => h("option",{selected:n === (sort[tab]||names[0]) ? "" : null},n)))) : null,
      h("span",{id:"say",role:"status"},st.say || ""), h("button",{type:"button",id:"again",hidden:st.saved ? null : "",onclick:() => show(st.id,true).catch(stale)},ic("again"),"Play it again")].filter(Boolean));
  }
  $("#again").hidden = !st.saved;
  if (T.views) document.querySelectorAll("#views span").forEach((e,i) => { e.textContent = T.items().filter(T.views[i][1]).length || ""; });
  if (fresh) {
    main.dataset.tab = tab;
    const box = {pipeline:() => [h("div.flow",{id:"flow"}),h("section.begin",{id:"begin",hidden:""}),h("section.log",{id:"log"},h("h2",null,"Activity"),h("div",{id:"list"}))], map:() => [h("div.map",{id:"map"},h("div",{id:"chart"}),h("div",{id:"list"}))],
      videos:() => [h("table",null,h("thead",null,h("tr",null,["","Video","Views per follower","Result","-Views","-Followers","-Saves","-Length",""].map(t => t[0] === "-" ? h("th.r",null,t.slice(1)) : h("th",null,t)))),h("tbody",{id:"list"}))], comments:() => [h("div.wall",{id:"list"})], blueprints:() => [h("div.cards",{id:"list"})]}[tab]();
    main.replaceChildren(...box, h("p.none",{hidden:""}));
  }
  let list = T.views ? T.items().filter(T.views[at][1]) : T.items();
  if (query && T.find) list = list.filter(x => (T.find(x)||"").toLowerCase().includes(query.toLowerCase()));
  if (T.sorts) list = [...list].sort(T.sorts[sort[tab] || Object.keys(T.sorts)[0]]);
  if (tab === "pipeline") { flow(); begin(); list = list.slice(-60).reverse(); }
  if (tab === "map") { const m = $("#map"), key = `${st.id}${st.videos.size}${st.judged}${st.winners.length}${innerWidth}x${innerHeight}`; if (m.dataset.k !== key) { m.dataset.k = key; spot = st.videos.size ? places() : new Map(); chart($("#chart")); } m.classList.toggle("judged",st.judged && !!st.winners.length); }
  const body = list.map((x,i) => {
    const key = T.key(x), sig = T.sig(x) + (tab === "map" ? innerWidth + "x" + innerHeight : ""), old = rows.get(key); if (old && old.sig === sig) return old.e;
    const e = T.card(x,i); e.style.setProperty("--i",tab === "pipeline" ? 0 : i); if (old) e.style.animation = "none"; rows.set(key,{sig,e}); return e;
  });
  const box = $("#list"), keep = new Set(body);          // touch only what changed, so the rest doesn't replay its entrance
  for (const e of [...box.children]) if (!keep.has(e)) e.remove();
  body.forEach((e,i) => { if (box.children[i] !== e) box.insertBefore(e, box.children[i] || null); });
  const none = main.querySelector(".none"); none.hidden = !!body.length || tab === "pipeline"; none.textContent = query ? "Nothing matches that search." : st.id ? "Nothing here yet. This fills up as the pipeline runs." : "No runs yet. Press New run to study your first niche.";
  if (tab === "map") $("#map").hidden = !body.length;
}
let first = false, apify = null;          // first: no saved runs yet. apify: null until we know
function begin(){
  const b = $("#begin"), on = first && !st.id; b.hidden = !on; $("#log").hidden = !st.id; if (!on) return;
  const step = (n, title, text, end) => h("article",null,h("b.num",null,String(n)),h("div",null,h("h3",null,title),h("p",null,text)),end);
  b.replaceChildren(h("h2",null,"Three steps to your first scripts"),
    step(1,"Connect Apify",["It pulls the TikToks. Save ",h("code",null,"APIFY_TOKEN=your_token")," in a file named ",h("code",null,".env"),", then reload."],apify === null ? tag("Checking") : apify ? tag("Connected",2,"check") : tag("Not connected",7,"warn")),
    step(2,"Sign in to Claude Code",["It writes the scripts. Run ",h("code",null,"claude")," once in your terminal and sign in."],null),
    step(3,"Pick a niche","A run takes about 4 minutes and $0.18 of Apify credit.",h("button.open",{type:"button",onclick:() => $("#ask").showModal()},"New run")));
}
function flow(){
  const f = $("#flow"), NS = "http://www.w3.org/2000/svg";
  if (!f.children.length) STEPS.forEach((s,i) => {
    if (i) { const w = document.createElementNS(NS,"svg"), p = document.createElementNS(NS,"path"); w.setAttribute("viewBox","0 0 34 12"); p.setAttribute("d","M0 6h34"); w.append(p); [0,-.31].forEach(d => { const c = document.createElementNS(NS,"circle"); c.setAttribute("cy",6); c.setAttribute("r",4); c.style.animationDelay = d + "s"; w.append(c); }); f.append(w); }
    f.append(h("section.node",{id:"n-"+s.k,title:s.about},h("header",null,ic(s.icon),h("h3",null,s.name)),h("div.big.num",null,"0"),h("div.unit",null,`${s.unit}, by ${s.on}`),h("div.state")));
  });
  STEPS.forEach((s,i) => {
    const n = $("#n-"+s.k), v = st.step[s.k]; n.className = "node " + v.s; n.querySelector(".big").textContent = v.n;
    const b = n.querySelector(".state"); if (b.dataset.s !== v.s) { b.dataset.s = v.s; b.replaceChildren(status(v.s)); }
    if (i) n.previousElementSibling.setAttribute("class","wire " + (v.s === "run" ? "go" : v.s === "ok" ? "ok" : ""));
  });
}
let again; addEventListener("resize",() => { clearTimeout(again); again = setTimeout(() => tab === "map" && paint(),120); });

/* ---- a finished script, as a storyboard ---- */
const blanks = text => text.split(/(\[[^\]]+\])/).filter(Boolean).map(x => x[0] === "[" ? h("mark",null,x.slice(1,-1)) : x);   // [placeholders] get highlighted
const lineText = (id, i) => { const s = st.scripts.get(id).script; return i === 0 ? s.hooks[st.hook[id]||0] : s.lines[i].say; };
function hot(k, on){ document.querySelectorAll(`[data-k="${k}"]`).forEach(e => e.classList.toggle("hot",on)); }
function paper(id){
  const v = st.videos.get(id), r = st.scripts.get(id), s = r.script, c = r.checks, total = Math.max(...r.beats.map(b => b.end),1), from = document.activeElement; let at = 0;
  const shut = () => { $("#paper").replaceChildren(); removeEventListener("keydown",key); paint(); from && from.isConnected && from.focus(); }, key = e => e.key === "Escape" && shut();
  const glow = k => k ? {"data-k":k, onmouseenter:() => hot(k,true), onmouseleave:() => hot(k,false)} : {};
  const shots = s.lines.map((l,i) => { const e = h("article.shot",{...glow(l.insight), style:`--i:${i}`},h("header.num.t"+(TONE[l.beat] ?? 3),null,h("span",null,l.beat),h("time",null,clock(at))),h("div.scene",null,l.show),h("p",null,blanks(lineText(id,i))),h("footer",null,l.insight ? `Uses reason ${l.insight}` : "")); at += l.seconds; return e; });
  const test = (ok, text) => h("li" + (ok ? "" : ".warn"),null,ic(ok ? "check" : "warn"),h("span",null,text));
  $("#paper").replaceChildren(h("section.doc",{role:"dialog","aria-modal":"true","aria-label":s.title},
    h("div.dbar",null,h("button.back",{type:"button","aria-label":"Back",onclick:shut},ic("back")),h("h1",null,s.title),tag(clock(s.seconds),null,"clock"),tag(`${c.quotes_ok}/${c.quotes} quotes real`,c.quotes_ok === c.quotes ? 2 : 7,"check"),
      h("div.acts",null,h("button",{type:"button",onclick:e => copy(id,e.currentTarget)},"Copy script"),h("button",{type:"button",onclick:() => download(id)},"Download"))),
    h("div.dbody",null,
      h("aside.ev",null,h("h2",null,"The original"),h("div.orig",null,pic(id),h("div",null,h("strong.num",null,times(st.scores[id])),h("p",null,`${big(v.views)} views from ${big(v.followers)} followers. ${big(v.saves)} saves. `,open(v.url) ? h("a",{href:v.url,target:"_blank",rel:"noreferrer"},"Watch") : null))),
        h("h2",null,`How it was built, ${clock(total)}`),strip(r.beats.map(b => [b.label,Math.max(b.end-b.start,.5)])),h("div.key",null,[...new Set(r.beats.map(b => b.label))].map(b => h("span.t"+(TONE[b] ?? 3),{style:"background:none;color:inherit"},b))),
        h("h2",null,"Why it worked"),h("ul.why",null,r.insights.map((x,i) => h("li",glow(i+1),h("b",null,h("i",null,String(i+1)),x.claim),h("q",null,x.quote),x.verified ? tag("Found in the " + x.source,2,"check") : tag("Not in the " + x.source + ". Treat as a guess",7,"warn"))))),
      h("div.sb",null,h("h2",null,"Pick your opening line"),h("fieldset.hooks",{"aria-label":"Opening line"},s.hooks.map((k,i) => h("label",null,h("input",{type:"radio",name:"hook",checked:i===(st.hook[id]||0)?"":null,onchange:() => { st.hook[id] = i; shots[0].querySelector("p").replaceChildren(...blanks(k)); }}),k))),
        h("h2",null,"Your storyboard"),h("div.board",null,shots),
        h("div.two",null,h("div",null,h("h2",null,"Checked before you see it"),h("ul.tests",{id:"tests"},
            test(c.quotes_ok === c.quotes,`${c.quotes_ok} of ${c.quotes} quotes found word for word in the source`),
            test(c.original, c.original ? `Original: longest phrase shared with the source is ${c.longest_copy} words` : `Too close to the source here: \u201c${c.copied}\u201d`),
            test(!c.numbers.length, c.numbers.length ? `Numbers not in your brief: ${c.numbers.map(n => n.value).join(", ")}` : "No numbers that are missing from your brief"),
            c.words > 105 ? test(false,`Runs long at ${c.words} spoken words. Trim before filming`) : null,
            (c.testimonials||[]).map(x => test(false,`Claims customers said something. Keep only if true: \u201c${x}\u201d`)),
            c.blanks.length ? test(false,`Fill in: ${c.blanks.join(" ")}`) : null, r.confirm.map(x => test(false,"Confirm before filming: " + x)))),
          h("div",null,h("h2",null,"Who it is for"),h("p",null,h("b",null,"Who: "),r.audience.who),h("p",null,h("b",null,"Want: "),r.audience.wants),h("p",null,h("b",null,"Doubt: "),r.audience.doubts),h("h2",null,"Caption"),h("p",null,s.caption),h("div.tags",null,s.hashtags.map(t => tag("#"+t.replace(/^#/,""),0)))))))));
  addEventListener("keydown",key); $(".back").focus({preventScroll:true});
}
function plain(id){
  const r = st.scripts.get(id), s = r.script; let at = 0;
  return [s.title.toUpperCase(), "", ...s.lines.flatMap((l,i) => { const o = [`${clock(at)}  ${lineText(id,i)}`, `      Show: ${l.show}`, ""]; at += l.seconds; return o; }),
    "Caption: " + s.caption, s.hashtags.map(t => "#" + t.replace(/^#/,"")).join(" "), ...(r.confirm.length ? ["", "Confirm before filming:", ...r.confirm.map(x => "- " + x)] : [])].join("\n");
}
async function copy(id, b){ try { await navigator.clipboard.writeText(plain(id)); b.textContent = "Copied"; } catch { b.textContent = "Copy blocked, use Download"; } setTimeout(() => b.textContent = "Copy script", 1600); }
function download(id){ const a = h("a",{href:URL.createObjectURL(new Blob([plain(id)],{type:"text/plain"})), download: st.scripts.get(id).script.title.toLowerCase().replace(/[^a-z0-9]+/g,"-") + ".txt"}); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }

/* ---- saved runs ---- */
const stale = e => { if (e !== "stale") oops(e.message || String(e)); };
const seen = {                           // one line in the activity log for each thing that really happened
  video:v => note("scrape",big(v.views)+" views",short(v)), win:w => note("rank",times(st.scores[w]),short(st.videos.get(w))), talk:(w,n) => note("listen",n+" comments","under \u201c"+short(st.videos.get(w)).slice(0,90)+"\u201d"),
  script:w => note("write",st.scripts.get(w).script.seconds+" seconds",st.scripts.get(w).script.title), check:w => { const c = st.scripts.get(w).checks; note("check",`${c.quotes_ok}/${c.quotes} real`,`quotes traced for \u201c${st.scripts.get(w).script.title}\u201d`); }};
function talk(id, cs){ cs.forEach((c,i) => st.talk.push({key:id+i+c.text.slice(0,12), id, text:c.text, likes:c.likes||0})); }
async function show(id, play){
  const r = await get("/api/run/" + id); reset(id); const t = token, win = r.ranked.winners.filter(w => r.scripts[w]), read = Object.values(r.comments).reduce((a,c) => a + c.length, 0);
  $("#paper").replaceChildren(); $("#niche").value = r.config.niche; $("#brand").value = r.config.brand; $("#past").value = id; $("#oops").hidden = true;
  st.scores = r.ranked.scores || {};
  const judge = () => { st.judged = true; st.mute = new Set(r.ranked.mute || []); };
  if (play){
    tab = "pipeline"; say("Replaying a saved run"); paint(true); await wait(500,t);
    step("scrape","run",0); for (const v of r.videos){ st.videos.set(v.id,v); seen.video(v); step("scrape",null,st.videos.size); await wait(62,t); } step("scrape","ok"); await wait(180,t);
    step("rank","run"); judge(); await wait(420,t); for (const w of win){ st.winners.push(w); seen.win(w); step("rank",null,st.winners.length); await wait(150,t); } step("rank","ok"); await wait(150,t);
    step("listen","run"); for (let n = 0; n < read; n += 2){ step("listen",null,n); await wait(30,t); } win.forEach(w => { talk(w, r.comments[w] || []); seen.talk(w,(r.comments[w] || []).length); }); step("listen","ok",read); await wait(150,t);
    step("write","run"); await wait(350,t); for (const w of win){ st.scripts.set(w,r.scripts[w]); seen.script(w); step("write",null,st.scripts.size); await wait(290,t); } step("write","ok"); await wait(120,t);
    step("check","run"); for (let n = 1; n <= r.summary.quotes_ok; n++){ step("check",null,n); await wait(55,t); } win.forEach(seen.check); step("check","ok");
  } else {
    r.videos.forEach(v => { st.videos.set(v.id,v); seen.video(v); }); judge(); st.winners = win; win.forEach(seen.win); win.forEach(w => { talk(w, r.comments[w] || []); seen.talk(w,(r.comments[w] || []).length); }); win.forEach(w => { st.scripts.set(w,r.scripts[w]); seen.script(w); }); win.forEach(seen.check);
    const n = {scrape:r.videos.length, rank:win.length, listen:read, write:win.length, check:r.summary ? r.summary.quotes_ok : 0}; for (const k in n) st.step[k] = {s:"ok", n:n[k]};
  }
  st.saved = true; if (r.summary) { st.when = `${day(r.summary.finished)}, ${r.summary.finished.slice(11)}`; say(`Scraping cost $${r.summary.cost.toFixed(2)}`); } paint(true);
}

/* ---- live runs: events are queued so that a burst still arrives step by step ---- */
function live(id){
  reset(id); tab = "pipeline"; const t = token, q = []; let busy = false, label = "Starting the scraper", on = "scrape"; const t0 = Date.now();
  st.step.scrape.s = "run"; say(label); paint(true); $("#run").disabled = true;
  const tick = setInterval(() => t === token ? say(`${label} \u00b7 ${clock((Date.now()-t0)/1000)}`) : clearInterval(tick), 500);
  const es = new EventSource("/api/events/" + id), end = () => { es.close(); clearInterval(tick); $("#run").disabled = false; budget(); };
  const act = {
    log: e => { label = e.text; },
    stage: e => { for (const s of STEPS) { if (s.k === e.name) break; if (st.step[s.k].s === "run") st.step[s.k].s = "ok"; } on = e.name; if (e.name === "write") label = "Claude is decoding each video and writing"; step(e.name,"run"); },
    video: async e => { st.videos.set(e.video.id,e.video); seen.video(e.video); step("scrape",null,st.videos.size); await wait(60,t); },
    ranked: async e => { st.scores = e.scores; st.mute = new Set(e.mute || []); st.judged = true; for (const w of e.winners){ st.winners.push(w); seen.win(w); step("rank",null,st.winners.length); await wait(250,t); } },
    comments: e => { talk(e.id, e.top || []); seen.talk(e.id,e.count); step("listen",null,st.step.listen.n + e.count); },
    script: e => { st.scripts.set(e.id,e.result); st.step.check.s = "run"; st.step.check.n += e.result.checks.quotes_ok; seen.script(e.id); seen.check(e.id); step("write",null,st.scripts.size); },
    done: async () => { end(); await runs(id); const was = tab; await show(id); tab = was === "pipeline" ? "blueprints" : was; rows.clear(); paint(true); },
    failed: e => { end(); step(on,"fail"); say("Stopped"); oops(e.text, e.can_resume ? id : null); }
  };
  es.onmessage = async m => { q.push(JSON.parse(m.data)); if (busy) return; busy = true; while (q.length && t === token) { const e = q.shift(); try { act[e.type] && await act[e.type](e); } catch (x) { if (x !== "stale") console.error(x); } } busy = false; };
}

/* ---- talking to the server ---- */
async function get(u, body){
  const r = await fetch(u, body ? {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)} : {});
  const j = await r.json(); if (!r.ok) throw new Error(j.error || "The app did not answer."); return j;
}
function oops(text, resume){
  $("#oops").hidden = false; $("#oops p").textContent = text; $("#resume").hidden = !resume;
  $("#resume").onclick = () => { $("#oops").hidden = true; get("/api/resume/" + resume, {}).then(() => live(resume)).catch(e => oops(e.message, resume)); };
}
async function budget(){
  $("#meter").hidden = false;
  try { const b = await get("/api/budget"); $("#left").textContent = `Apify credit $${b.left.toFixed(2)}`; $("#meter").title = `Resets ${b.resets}`; $("#fill").style.transform = `scaleX(${b.left/b.limit})`; apify = true; }
  catch { $("#left").textContent = "Apify not connected"; $("#fill").style.transform = "scaleX(0)"; apify = false; }
  if (first) paint();
}
async function runs(pick){
  const r = await get("/api/runs"), s = $("#past"); $("#pastl").hidden = !r.runs.length;
  s.replaceChildren(...r.runs.map(x => h("option",{value:x.id}, `${x.niche}, ${day(x.finished)}`))); if (pick) s.value = pick; return r;
}
$("#form").onsubmit = async e => {
  e.preventDefault(); $("#run").disabled = true;
  try { const r = await get("/api/run",{niche:$("#niche").value, brand:$("#brand").value, videos:24, winners:4}); $("#ask").close(); live(r.id); }
  catch (x) { $("#run").disabled = false; $("#ask").close(); oops(x.message); }
};
$("#new").onclick = () => $("#ask").showModal();
$("#cancel").onclick = () => $("#ask").close();
$("#hush").onclick = () => { $("#oops").hidden = true; };
$("#past").onchange = e => show(e.target.value).catch(stale);
window.outlier = {show, go, paper};
(async () => {
  reset(); paint(true); budget();
  try { const r = await runs(), q = new URLSearchParams(location.search); if (r.active) live(r.active); else if (r.runs.length) await show(r.runs[0].id, q.has("play")); else { first = true; paint(); } }
  catch (e) { stale(e); }
})();
