// @ts-nocheck
/* Home Consultoria (Hub) — visões "Hub" e "Nova proposta" do Início do Consultor.
 * Página autônoma que a V6_23 abria num quadro (iframe). Aqui ela roda dentro de um Shadow DOM
 * (PaginaEmbutida.tsx): o CSS, o HTML e o script são os da V6, sem mudar dados, regras ou textos;
 * só "html/body" do CSS viram o contêiner da página. */
export const css = "\n:host{\n  --bg:#f4f5f7; --surface:#ffffff; --panel:#fbfbfc; --card:#eceef2; --card-hover:#e6e8ed;\n  --ink:#1f2328; --ink-2:#3b4048; --muted:#6b717c; --muted-2:#9097a2; --line:#e3e6eb; --line-2:#d5d9e0;\n  --bar:#c9ccd3; --bar-dark:#23272e; --track:#e8eaee;\n  --yellow:#f6b900; --yellow-ink:#2b2100; --pending-bg:#fff2c6; --pending-ink:#7a5a00;\n  --chip-off:#f8e1e4; --chip-off-ink:#6b4a50; --neg:#c62f2f;\n  --font:\"Segoe UI\",-apple-system,BlinkMacSystemFont,\"Helvetica Neue\",Arial,sans-serif;\n}\n*{box-sizing:border-box}\n:host,.hbody{margin:0;background:var(--bg);color:var(--ink);font-family:var(--font);font-size:14px;line-height:1.4;-webkit-font-smoothing:antialiased}\nbutton{font:inherit;color:inherit;cursor:pointer}\ntable{border-collapse:collapse;font-size:inherit;color:inherit}\n.page{max-width:1180px;margin:0 auto;padding:28px 28px 64px}\n\n/* ---------- Top bar ---------- */\n.topbar{display:flex;align-items:center;justify-content:space-between;gap:16px}\n.search{display:flex;align-items:center;gap:8px;width:420px;max-width:100%;height:38px;padding:0 12px 0 14px;background:#eceef1;border-radius:10px}\n.search input{flex:1;border:0;background:transparent;outline:0;font:inherit;font-size:13px;color:var(--ink)}\n.search input::placeholder{color:var(--muted-2)}\n.search svg{width:16px;height:16px;stroke:var(--ink-2)}\n.top-actions{display:flex;align-items:center;gap:18px}\n.ghost{display:inline-flex;align-items:center;gap:6px;background:none;border:0;padding:6px 4px;font-size:13px;font-weight:600;color:var(--ink-2)}\n.ghost svg{width:14px;height:14px}\n.iconbtn{width:30px;height:30px;border-radius:50%;border:0;background:none;display:grid;place-items:center}\n.iconbtn svg{width:17px;height:17px;stroke:var(--ink-2)}\n.user{display:flex;align-items:center;gap:10px}\n.avatar{width:32px;height:32px;border-radius:50%;background:#e4e6ea;display:grid;place-items:center;font-size:11px;font-weight:700;color:var(--ink-2)}\n.user b{display:block;font-size:12.5px;font-weight:600}\n.user small{display:block;font-size:11px;color:var(--muted)}\n.menu-wrap{position:relative}\n.menu{position:absolute;right:0;top:calc(100% + 6px);min-width:200px;background:var(--surface);border:1px solid var(--line);border-radius:10px;box-shadow:0 10px 30px -10px rgba(20,24,32,.25);padding:6px;z-index:30}\n.menu button{display:block;width:100%;text-align:left;background:none;border:0;padding:8px 10px;border-radius:7px;font-size:13px}\n.menu button:hover{background:#f1f2f5}\n.menu label{display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:7px;font-size:13px;cursor:pointer}\n.menu label:hover{background:#f1f2f5}\n.menu .mh{font-size:11px;color:var(--muted);padding:6px 10px 4px;text-transform:uppercase;letter-spacing:.04em}\n\n/* ---------- Title ---------- */\n.head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-top:22px;flex-wrap:wrap}\nh1{margin:0;font-size:31px;font-weight:600;letter-spacing:-.01em;color:var(--ink)}\n.head p{margin:4px 0 0;font-size:12.5px;color:var(--muted)}\n.head-right{display:flex;gap:10px;align-items:center}\n.pill{display:inline-flex;align-items:center;gap:7px;height:32px;padding:0 13px;border-radius:999px;background:#eef0f3;border:1px solid var(--line);font-size:11.5px;color:var(--ink-2)}\n.pill svg{width:13px;height:13px;stroke:var(--muted)}\nbutton.pill{cursor:pointer}\n\n/* ---------- KPI ---------- */\n.kpi-head{display:flex;justify-content:space-between;align-items:flex-end;margin-top:52px}\n.hint{font-size:12px;color:var(--muted)}\n.link{display:inline-flex;align-items:center;gap:6px;background:none;border:0;font-size:12px;font-weight:600;color:var(--ink-2);padding:4px}\n.link svg{width:13px;height:13px;stroke:var(--ink-2)}\n.kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:14px;margin-top:12px}\n.kpi{position:relative;text-align:left;background:var(--card);border:1.5px solid transparent;border-radius:14px;padding:16px 16px 14px;min-height:150px;display:flex;flex-direction:column;transition:background .15s,border-color .15s,box-shadow .15s}\n.kpi:hover{background:var(--card-hover)}\n.kpi[aria-pressed=\"true\"]{background:var(--bg);border-color:#9ba1aa;box-shadow:0 1px 0 rgba(0,0,0,.02)}\n.kpi .t{font-size:12.5px;font-weight:700;color:var(--ink)}\n.kpi .s{font-size:11px;color:var(--muted);margin-top:3px}\n.kpi .v{margin-top:auto;display:flex;align-items:baseline;gap:4px;padding-top:18px}\n.kpi .v .cur{font-size:12px;color:var(--ink-2)}\n.kpi .v .n{font-size:32px;font-weight:400;letter-spacing:-.02em;line-height:1;font-variant-numeric:tabular-nums}\n.kpi .v .u{font-size:11px;color:var(--ink-2)}\n.kpi .f{font-size:10.5px;color:var(--muted);margin-top:8px}\n\n/* ---------- Detail panel ---------- */\n.detail{margin-top:16px;background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:22px 24px 18px;box-shadow:0 8px 24px -18px rgba(20,24,32,.25);animation:drop .18s ease-out}\n@keyframes drop{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}\n.detail-h{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}\n.detail h2{margin:0;font-size:17px;font-weight:600}\n.detail .sub{margin:4px 0 0;font-size:11.5px;color:var(--muted)}\n.close{width:28px;height:28px;border:0;background:none;border-radius:50%;display:grid;place-items:center;color:var(--muted)}\n.close:hover{background:#eceef1}\n.close svg{width:14px;height:14px;stroke:currentColor}\n.split{margin-top:16px}\n.split .bar{display:flex;height:10px;border-radius:99px;overflow:hidden;background:var(--bar)}\n.split .bar i{display:block;height:100%;background:var(--bar-dark);border-radius:99px 0 0 99px}\n.split .leg{display:flex;gap:22px;margin-top:8px;font-size:11px;color:var(--ink-2)}\n.split .leg b{font-weight:600}\n.tscroll{overflow-x:auto;margin-top:14px}\n.atu-sum{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:4px 0 14px}\n.atu-card{border:1px solid var(--line);border-radius:12px;padding:12px 14px;background:#fff;min-width:0}\n.atu-card small{display:block;font-size:11.5px;font-weight:600;color:var(--ink-2)}\n.atu-card b{display:block;font-size:22px;margin:4px 0 6px;color:var(--ink)}.atu-card b em{font-style:normal;font-size:12px;font-weight:600;color:var(--ink-2)}\n.atu-card span{font-size:12px;color:var(--ink-2)}.atu-card.warn{border-color:#f0c36d;background:#fffaf0}.atu-card.warn b{color:#9a5b00}\n.atu-bar,.atu-split{display:flex;height:8px;border-radius:6px;overflow:hidden;background:#eceef2;margin-bottom:6px}.atu-bar i{background:#2f9e5b}\n.atu-split i.in,.dot.in{background:#1d1d1b}.atu-split i.ex,.dot.ex{background:#f2c200}\n.dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px;vertical-align:0}\n.age{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:600}\n.age.ok{background:#e6f4ea;color:#1f7a44}.age.mid{background:#fff3d6;color:#8a5a00}.age.old{background:#fde4e1;color:#a3302a}\n.insts{display:flex;gap:4px;flex-wrap:wrap}.inst{font-size:11px;padding:2px 7px;border-radius:6px;background:#f1f2f5;color:var(--ink-2)}.inst b{color:var(--ink);font-weight:600}\ntable.dt .eq{color:#1f7a44;font-weight:600}table.dt .dif{color:#a3302a;font-weight:700}table.dt .muted{color:#a0a4ad}\ntable.dt tr.is-old td:first-child{box-shadow:inset 4px 0 0 #D92D20}table.dt tr.is-mid td:first-child{box-shadow:inset 4px 0 0 #F79009}\n@media (max-width:900px){.atu-sum{grid-template-columns:1fr}}\n.kpis.k7 .kpi{padding:14px 12px 12px!important}.kpis.k7 .kpi .n{font-size:28px!important;letter-spacing:-.5px}.kpis.k7 .kpi .u,.kpis.k7 .kpi .cur{font-size:11px!important}\ntable.atu-t th small{display:block;font-weight:500;font-size:10.5px;color:var(--ink-2);text-transform:none;letter-spacing:0;margin-top:1px}\ntable.atu-t tr.grp th{font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;padding-bottom:4px;border-bottom:0}\ntable.atu-t th.g-xp{color:#1d1d1b;border-bottom:3px solid #1d1d1b!important;text-align:left}table.atu-t th.g-ex{color:#8a6d00;border-bottom:3px solid #f2c200!important;text-align:left}\ntable.atu-t .g-xp1,table.atu-t .g-ex1,table.atu-t .g-tt1{border-left:1px solid var(--line)}\ntable.atu-t .upd{display:flex;flex-direction:column;gap:3px;align-items:flex-start;white-space:nowrap}\n.hbody .kpis .kpi[data-k=\"desat\"]{background:#FEF3F2!important;border:1.5px solid #D92D20!important;box-shadow:none!important}\n.hbody .kpis .kpi[data-k=\"desat\"] .t,.hbody .kpis .kpi[data-k=\"desat\"] .s,.hbody .kpis .kpi[data-k=\"desat\"] .n,.hbody .kpis .kpi[data-k=\"desat\"] .u,.hbody .kpis .kpi[data-k=\"desat\"] .f{color:#B42318!important}\n.hbody .kpis .kpi[data-k=\"desat\"][aria-pressed=\"true\"]{background:#FEE4E2!important;box-shadow:0 0 0 3px rgba(217,45,32,.18)!important}\ntable.atu-t .sortbtn{all:unset;cursor:pointer;display:block;font:inherit;font-weight:inherit;color:inherit}table.atu-t .sortbtn .ar{margin-left:5px;font-size:10px;color:var(--ink-2)}table.atu-t .sortbtn.on .ar{color:#1d1d1b}table.atu-t .sortbtn:focus-visible{outline:2px solid #2d6cdf;outline-offset:2px;border-radius:4px}\n.atu-leg{display:flex;gap:16px;flex-wrap:wrap;font-size:12px;color:var(--ink-2);margin-top:8px}.atu-leg .lb{display:inline-block;width:4px;height:14px;border-radius:2px;margin-right:6px;vertical-align:-2px}.atu-leg .lb.mid{background:#F79009}.atu-leg .lb.old{background:#D92D20}\n.hbody .kpis .kpi[data-k=\"desat\"][data-st=\"2\"]{background:#ECFDF3!important;border-color:#067647!important}.hbody .kpis .kpi[data-k=\"desat\"][data-st=\"2\"] .t,.hbody .kpis .kpi[data-k=\"desat\"][data-st=\"2\"] .s,.hbody .kpis .kpi[data-k=\"desat\"][data-st=\"2\"] .n,.hbody .kpis .kpi[data-k=\"desat\"][data-st=\"2\"] .u,.hbody .kpis .kpi[data-k=\"desat\"][data-st=\"2\"] .f{color:#067647!important}.hbody .kpis .kpi[data-k=\"desat\"][data-st=\"2\"][aria-pressed=\"true\"]{background:#D1FADF!important;box-shadow:0 0 0 3px rgba(6,118,71,.18)!important}\n#detailSlot .atu-t{font-size:12.5px}#detailSlot .tscroll:has(.atu-t){max-height:620px;overflow:auto}#detailSlot .atu-t thead th{position:sticky;background:#fff;z-index:2}#detailSlot .atu-t thead tr.grp th{top:0}#detailSlot .atu-t thead tr:not(.grp) th{top:26px}\ntable.dt{width:100%;font-size:12.5px}\ntable.dt th{text-align:left;font-weight:600;font-size:11.5px;color:var(--ink-2);padding:10px 12px;border-bottom:1px solid var(--line);white-space:nowrap}\ntable.dt td{padding:11px 12px;border-bottom:1px solid #eef0f3;color:var(--ink-2);white-space:nowrap;font-variant-numeric:tabular-nums}\ntable.dt tbody tr:last-child td{border-bottom:0}\ntable.dt tbody tr:hover td{background:#f4f5f8}\n.neg{color:var(--neg);font-weight:700}\n.neg-soft{color:var(--neg)}\n.strong{font-weight:700;color:var(--ink)}\n.detail-f{display:flex;justify-content:space-between;align-items:center;margin-top:14px}\n.detail-f small{font-size:11px;color:var(--muted)}\n.btn-y{background:var(--yellow);color:var(--yellow-ink);border:0;border-radius:999px;padding:9px 18px;font-size:12px;font-weight:700;box-shadow:0 2px 0 rgba(0,0,0,.06)}\n.btn-y:hover{filter:brightness(.97)}\n.chips{display:flex;gap:10px;align-items:center;margin-top:14px}\n.chip{border:0;border-radius:8px;padding:8px 16px;font-size:12px;background:var(--chip-off);color:var(--chip-off-ink)}\n.chip[aria-pressed=\"true\"]{background:var(--bar-dark);color:#fff;font-weight:600}\n.chip-clear{border:0;background:none;font-size:12px;font-weight:600;color:var(--ink-2);padding:8px 6px}\n.origin{display:inline-block;font-size:10.5px;font-weight:600;padding:2px 8px;border-radius:99px;background:#eceef2;color:var(--ink-2)}\n\n/* ---------- Visão patrimonial ---------- */\n.sec{margin-top:44px}\n.sec h2.big{margin:0;font-size:22px;font-weight:500;color:var(--ink)}\n.sec .sec-sub{margin:4px 0 0;font-size:11.5px;color:var(--muted)}\n.vp{display:grid;grid-template-columns:1.62fr 1fr;gap:18px;margin-top:16px}\n.box{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:20px 22px 16px;min-width:0}\n.box-h{display:flex;justify-content:space-between;align-items:center;gap:10px}\n.box-h h3{margin:0;font-size:14px;font-weight:700}\n.box-h .delta{font-size:11px;color:var(--muted)}\n.chart{position:relative;margin-top:14px}\n.chart svg{display:block;width:100%;height:auto;overflow:visible}\n.chart .ax{font-size:9px;fill:var(--muted-2)}\n.chart .vl{font-size:9.5px;fill:var(--muted);text-anchor:middle}\n.chart .xl{font-size:8.5px;fill:var(--muted-2);text-anchor:middle;text-transform:uppercase}\n.chart rect.b{fill:var(--bar);transition:fill .12s}\n.chart rect.b.last{fill:var(--bar-dark)}\n.chart rect.b:hover{fill:#a9adb6}\n.chart rect.b.last:hover{fill:#000}\n.tip{position:absolute;pointer-events:none;background:var(--bar-dark);color:#fff;font-size:11.5px;padding:6px 9px;border-radius:7px;white-space:nowrap;transform:translate(-50%,-110%);box-shadow:0 6px 16px -8px rgba(0,0,0,.4)}\n.foot{font-size:10.5px;color:var(--muted);margin-top:10px}\n.seg{display:inline-flex;background:#eceef1;border-radius:999px;padding:3px}\n.seg button{border:0;background:none;border-radius:999px;padding:5px 12px;font-size:11px;font-weight:600;color:var(--muted)}\n.seg button[aria-pressed=\"true\"]{background:var(--surface);color:var(--ink);box-shadow:0 1px 3px rgba(0,0,0,.12)}\n.comp{display:flex;flex-direction:column;gap:14px;margin-top:18px}\n.comp .row{display:grid;grid-template-columns:1fr auto;align-items:end;gap:4px 10px}\n.comp .nm{font-size:11.5px;color:var(--ink-2)}\n.comp .vv{font-size:11px;color:var(--ink-2);text-align:right}\n.comp .vv b{font-weight:700}\n.comp .tr{grid-column:1/-1;height:7px;border-radius:99px;background:var(--track);overflow:hidden}\n.comp .tr i{display:block;height:100%;background:var(--bar-dark);border-radius:99px;transition:width .45s cubic-bezier(.2,.7,.2,1)}\n\n/* ---------- Minha carteira ---------- */\n.filters{display:flex;align-items:center;gap:10px;margin-top:16px;flex-wrap:wrap}\n.fsearch{display:flex;align-items:center;gap:8px;width:320px;height:36px;padding:0 12px;background:#eceef1;border-radius:9px}\n.fsearch input{flex:1;border:0;background:transparent;outline:0;font:inherit;font-size:12.5px}\n.fsearch svg{width:15px;height:15px;stroke:var(--ink-2)}\n.dd{position:relative}\n.dd > button{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 12px;border-radius:9px;border:1px solid transparent;background:#eef0f3;font-size:12px;color:var(--ink-2)}\n.dd > button.active{background:var(--surface);border-color:var(--line-2);font-weight:600;color:var(--ink)}\n.dd > button svg{width:12px;height:12px;stroke:var(--muted)}\n.dd .menu{left:0;right:auto}\n.fclear{border:0;background:none;font-size:12px;font-weight:700;color:var(--ink-2);padding:6px 8px}\n.ftools{margin-left:auto;display:flex;gap:6px}\n.ftools button{width:30px;height:30px;border:0;border-radius:8px;background:none;display:grid;place-items:center}\n.ftools button:hover{background:#eceef1}\n.ftools svg{width:15px;height:15px;stroke:var(--ink-2)}\ntable.ct{width:100%;font-size:12px;margin-top:10px}\ntable.ct th{text-align:left;font-weight:600;font-size:11px;color:var(--ink-2);padding:10px 10px;border-bottom:1px solid var(--line);white-space:nowrap;cursor:pointer;user-select:none}\ntable.ct th:hover{color:var(--ink)}\ntable.ct th .ar{font-size:9px;margin-left:3px;color:var(--muted-2)}\ntable.ct td{padding:10px 10px;border-bottom:1px solid #eceef2;color:var(--ink-2);white-space:nowrap;vertical-align:middle;font-variant-numeric:tabular-nums}\ntable.ct tbody tr:hover td{background:#f0f1f4}\n.cn b{display:block;font-size:11.5px;font-weight:700;color:var(--ink);letter-spacing:.01em}\n.cn small{display:block;font-size:10.5px;color:var(--muted-2);margin-top:1px}\n.pend{display:inline-flex;align-items:center;gap:6px;background:var(--pending-bg);color:var(--pending-ink);font-size:10.5px;font-weight:600;border-radius:5px;padding:3px 9px}\n.pend::before{content:\"\";width:5px;height:5px;border-radius:50%;background:#e0a500}\n.pager{display:flex;justify-content:flex-end;align-items:center;gap:22px;margin-top:12px;font-size:11px;color:var(--ink-2)}\n.pager select{font:inherit;font-size:11px;border:1px solid var(--line-2);border-radius:6px;padding:2px 4px;background:var(--surface)}\n.pager button{border:0;background:none;width:24px;height:24px;border-radius:6px;font-size:13px;color:var(--ink-2)}\n.pager button:disabled{color:var(--muted-2);cursor:default}\n.pager button:not(:disabled):hover{background:#eceef1}\n.note{font-size:10.5px;color:var(--muted);margin-top:28px}\n.empty td{text-align:center;color:var(--muted);padding:26px}\n.hidden{display:none!important}\n/* ---------- Mapa de integração ---------- */\n:host{--dir:#0e9f9a;--dir-soft:#dff5f3;--dir-ink:#06615e;--ind:#7fcf8a;--ind-soft:#ecf8ee;--ind-ink:#2f7a3a}\n.maplegend{display:flex;align-items:center;gap:16px;flex-wrap:wrap;margin-top:18px;padding:10px 14px;background:var(--surface);border:1px solid var(--line);border-radius:12px;font-size:12px;color:var(--ink-2)}\n.maplegend b{font-weight:700;color:var(--ink)}\n.maplegend .sw{display:inline-block;width:14px;height:14px;border-radius:4px;vertical-align:-2px;margin-right:6px}\n.maplegend .sw.d{background:var(--dir-soft);border:2px solid var(--dir)}\n.maplegend .sw.i{background:var(--ind-soft);border:2px solid var(--ind)}\n.maplegend .tgl{margin-left:auto;display:inline-flex;align-items:center;gap:8px;cursor:pointer;font-weight:600}\n.maplegend .tgl input{appearance:none;width:34px;height:20px;border-radius:99px;background:#cfd3da;position:relative;cursor:pointer;transition:background .2s;margin:0}\n.maplegend .tgl input::after{content:\"\";position:absolute;top:3px;left:3px;width:14px;height:14px;border-radius:50%;background:#fff;transition:left .2s}\n.maplegend .tgl input:checked{background:var(--dir)}\n.maplegend .tgl input:checked::after{left:17px}\n.hbody.map [data-map]{position:relative}\n.hbody.map [data-map=\"dir\"]{outline:2px solid var(--dir);outline-offset:2px;background-color:var(--dir-soft)}\n.hbody.map [data-map=\"ind\"]{outline:2px solid var(--ind);outline-offset:2px;background-color:var(--ind-soft)}\n.hbody.map .kpi[data-map],.hbody.map .box[data-map]{outline-offset:3px}\n.hbody.map [data-map]::after{position:absolute;top:-10px;right:12px;font:700 9.5px var(--font);letter-spacing:.04em;text-transform:uppercase;padding:2px 7px;border-radius:99px;pointer-events:none;z-index:2}\n.hbody.map [data-map=\"dir\"]::after{content:\"Ação direta\";background:var(--dir);color:#fff}\n.hbody.map [data-map=\"ind\"]::after{content:\"Indireta · BFF\";background:var(--ind);color:#123d18}\n.hbody.map td[data-map],.hbody.map th[data-map],.hbody.map span[data-map]{outline:0}\n.hbody.map td[data-map]::after,.hbody.map th[data-map]::after,.hbody.map span[data-map]::after{content:none}\n.hbody.map td[data-map=\"dir\"]{background:var(--dir-soft);color:var(--dir-ink);box-shadow:inset 2px 0 0 var(--dir),inset -2px 0 0 var(--dir)}\n.hbody.map th[data-map=\"dir\"]{background:var(--dir);color:#fff;border-radius:6px 6px 0 0}\n.hbody.map tbody tr:last-child td[data-map=\"dir\"]{box-shadow:inset 2px 0 0 var(--dir),inset -2px 0 0 var(--dir),inset 0 -2px 0 var(--dir)}\n.hbody.map span[data-map=\"ind\"]{border-radius:5px;padding:1px 5px;box-shadow:0 0 0 1.5px var(--ind)}\n.hbody.map .split[data-map=\"ind\"]{padding:8px 10px;border-radius:10px}\n@media (max-width:1100px){.kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.vp{grid-template-columns:1fr}}\n@media (max-width:640px){.kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.page{padding:20px 16px 48px}.topbar{flex-wrap:wrap}.search{width:100%}.fsearch{width:100%}}\n";
export const body = "\n<div class=\"page\">\n\n  <!-- Top bar -->\n  <div class=\"topbar\">\n    <label class=\"search\">\n      <input id=\"gsearch\" type=\"text\" placeholder=\"Buscar cliente, código ou página\" aria-label=\"Buscar cliente, código ou página\">\n      <svg viewBox=\"0 0 24 24\" fill=\"none\" stroke-width=\"2\" stroke-linecap=\"round\"><circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"m20 20-3.5-3.5\"/></svg>\n    </label>\n    <div class=\"top-actions\">\n      <div class=\"menu-wrap\">\n        <button class=\"ghost\" id=\"ordensBtn\" type=\"button\" aria-haspopup=\"true\" aria-expanded=\"false\">\n          <svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\"><path d=\"m6 9 6 6 6-6\"/></svg>Ordens\n        </button>\n        <div class=\"menu hidden\" id=\"ordensMenu\" role=\"menu\">\n          <button type=\"button\" role=\"menuitem\">Boleta de renda fixa</button>\n          <button type=\"button\" role=\"menuitem\">Boleta de fundos</button>\n          <button type=\"button\" role=\"menuitem\">Ordens em aberto</button>\n        </div>\n      </div>\n      <button class=\"iconbtn\" type=\"button\" aria-label=\"Notificações\">\n        <svg viewBox=\"0 0 24 24\" fill=\"none\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9\"/><path d=\"M10.3 21a1.94 1.94 0 0 0 3.4 0\"/></svg>\n      </button>\n      <div class=\"user\">\n        <span class=\"avatar\">CE</span>\n        <span><b>Consultor Exemplo</b><small>A00000 · XP Consultoria</small></span>\n      </div>\n    </div>\n  </div>\n\n  <!-- Title -->\n  <div class=\"head\">\n    <div>\n      <h1>Home Consultoria</h1>\n      <p>Carteira de clientes sob sua consultoria (CaaS)</p>\n    </div>\n    <div class=\"head-right\">\n      <span class=\"pill\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke-width=\"2\" stroke-linecap=\"round\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 11v5M12 8h.01\"/></svg>AuM base Set/2026 · atualização mensal</span>\n      <div class=\"menu-wrap\">\n        <button class=\"pill\" id=\"consBtn\" type=\"button\" aria-haspopup=\"true\" aria-expanded=\"false\">\n          <svg viewBox=\"0 0 24 24\" fill=\"none\" stroke-width=\"2\" stroke-linecap=\"round\"><circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6\"/></svg>\n          Consultor Exemplo\n          <svg viewBox=\"0 0 24 24\" fill=\"none\" stroke-width=\"2.2\" stroke-linecap=\"round\"><path d=\"m6 9 6 6 6-6\"/></svg>\n        </button>\n        <div class=\"menu hidden\" id=\"consMenu\" role=\"menu\">\n          <button type=\"button\" role=\"menuitem\">Consultor Exemplo</button>\n        </div>\n      </div>\n    </div>\n  </div>\n\n  <div class=\"maplegend\" role=\"group\" aria-label=\"Mapa de integração\">\n    <b>Mapa de integração</b>\n    <span><i class=\"sw d\"></i>Ação direta: dado entregue pela nossa API</span>\n    <span><i class=\"sw i\"></i>Indireta: calculado no BFF a partir dos dados da API</span>\n    <label class=\"tgl\"><input type=\"checkbox\" id=\"mapToggle\" checked aria-label=\"Mostrar mapa de integração\"> Mostrar marcação</label>\n  </div>\n\n  <!-- KPIs -->\n  <div class=\"kpi-head\">\n    <span class=\"hint\">Clique em um indicador para ver os clientes que o compõem</span>\n    <div class=\"menu-wrap\">\n      <button class=\"link\" id=\"custBtn\" type=\"button\" aria-haspopup=\"true\" aria-expanded=\"false\">\n        <svg viewBox=\"0 0 24 24\" fill=\"none\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 20h9\"/><path d=\"M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z\"/></svg>Personalizar indicadores\n      </button>\n      <div class=\"menu hidden\" id=\"custMenu\"><div class=\"mh\">Indicadores exibidos</div></div>\n    </div>\n  </div>\n  <div class=\"kpis\" id=\"kpis\"></div>\n  <div id=\"detailSlot\"></div>\n\n  <!-- Visão patrimonial -->\n  <section class=\"sec\">\n    <h2 class=\"big\">Visão patrimonial</h2>\n    <p class=\"sec-sub\">AuM consolidado em todas as instituições · fechamento mensal</p>\n    <div class=\"vp\">\n      <div class=\"box\" data-map=\"dir\">\n        <div class=\"box-h\"><h3>Evolução do AuM</h3><span class=\"delta\">+24,5% em 12 meses</span></div>\n        <div class=\"chart\" id=\"chart\"></div>\n        <div class=\"foot\">Valores em R$ milhões. Considera apenas clientes com patrimônio consolidado no mês.</div>\n      </div>\n      <div class=\"box\">\n        <div class=\"box-h\">\n          <h3>Composição da carteira</h3>\n          <div class=\"seg\" role=\"group\" aria-label=\"Agrupar por\">\n            <button type=\"button\" data-g=\"esc\" aria-pressed=\"true\">Escritório</button>\n            <button type=\"button\" data-g=\"faixa\" aria-pressed=\"false\">Faixa de AuM</button>\n          </div>\n        </div>\n        <div class=\"comp\" id=\"comp\"></div>\n        <div class=\"foot\" style=\"margin-top:16px\">% sobre o AuM consolidado (R$ 782,0 MM).</div>\n      </div>\n    </div>\n  </section>\n\n  <!-- Minha carteira -->\n  <section class=\"sec\" id=\"carteira\">\n    <h2 class=\"big\">Minha carteira</h2>\n    <div class=\"filters\">\n      <label class=\"fsearch\">\n        <input id=\"fq\" type=\"text\" placeholder=\"Buscar por nome, CPF ou conta\" aria-label=\"Buscar por nome, CPF ou conta\">\n        <svg viewBox=\"0 0 24 24\" fill=\"none\" stroke-width=\"2\" stroke-linecap=\"round\"><circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"m20 20-3.5-3.5\"/></svg>\n      </label>\n      <div class=\"dd\" data-f=\"esc\"></div>\n      <div class=\"dd\" data-f=\"ass\"></div>\n      <div class=\"dd\" data-f=\"faixa\"></div>\n      <div class=\"dd\" data-f=\"cons\"></div>\n      <div class=\"dd\" data-f=\"entrada\"></div>\n      <button class=\"fclear\" id=\"fclear\" type=\"button\">Limpar</button>\n      <div class=\"ftools\">\n        <button type=\"button\" id=\"dl\" aria-label=\"Exportar CSV\" title=\"Exportar CSV\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 4v11M7 10l5 5 5-5M5 20h14\"/></svg></button>\n        <div class=\"menu-wrap\">\n          <button type=\"button\" id=\"colBtn\" aria-label=\"Colunas\" title=\"Colunas\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke-width=\"2\" stroke-linejoin=\"round\"><rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"2\"/><path d=\"M10 4v16\"/></svg></button>\n          <div class=\"menu hidden\" id=\"colMenu\"><div class=\"mh\">Colunas</div></div>\n        </div>\n      </div>\n    </div>\n    <div class=\"tscroll\" style=\"margin-top:0\">\n      <table class=\"ct\" id=\"ct\"><thead></thead><tbody></tbody></table>\n    </div>\n    <div class=\"pager\">\n      <span>Tamanho da página <select id=\"psize\"><option>20</option><option>50</option><option>100</option></select></span>\n      <span id=\"prange\">1 a 14 de 243</span>\n      <span style=\"display:inline-flex;align-items:center;gap:4px\"><button type=\"button\" id=\"pprev\" aria-label=\"Página anterior\" disabled>‹</button><span id=\"ppage\">Página 1 de 13</span><button type=\"button\" id=\"pnext\" aria-label=\"Próxima página\">›</button></span>\n    </div>\n    <p class=\"note\">Protótipo V1 · dados fictícios.</p>\n  </section>\n</div>\n\n";
export const bodyCls = "map";
export const fontes = [];
export function run(document, window, localStorage) {

(function(){
  /* ================= DADOS ================= */
  const CLIENTS = [
    {nome:"Helena Martins Prado",conta:"1048229",cpf:"***.482.110-**",aum:28.4,auc:11.2,saldo:"R$ 2,8 MM",saldoN:2.8,ass:"Pedro Alves",esc:"Escritório Alpha",entrada:"12/03/2025",taxa:"0,90%",cons:"30/09/2026",seg:"Private",aniv:"03/11"},
    {nome:"Ricardo Teixeira Lopes",conta:"2231904",cpf:"***.119.604-**",aum:24.1,auc:15.6,saldo:"R$ 420 mil",saldoN:.42,ass:"Marina Rocha",esc:"Beta Investimentos",entrada:"06/07/2024",taxa:"0,75%",cons:"31/08/2026",seg:"Private"},
    {nome:"Fernanda Queiroz Lima",conta:"3390127",cpf:"***.774.230-**",aum:19.3,auc:6.8,saldo:"R$ 2,1 MM",saldoN:2.1,ass:"Rafael Nunes",esc:"Gamma Capital",entrada:"21/01/2026",taxa:"0,90%",cons:"30/09/2026",seg:"Private",aniv:"27/10"},
    {nome:"Eduardo Brandão Costa",conta:"1167342",cpf:"***.305.991-**",aum:16.7,auc:9.9,saldo:"R$ 1,8 MM",saldoN:1.8,ass:"Pedro Alves",esc:"Escritório Alpha",entrada:"30/09/2024",taxa:"0,80%",cons:"30/09/2026",seg:"Signature"},
    {nome:"Patrícia Moreira Sales",conta:"4402871",cpf:"***.626.447-**",aum:14.2,auc:4.1,saldo:"R$ 950 mil",saldoN:.95,ass:"Bianca Torres",esc:"Delta Invest",entrada:"02/05/2025",taxa:"1,00%",cons:"30/09/2026",seg:"Signature",aniv:"08/11"},
    {nome:"Marcelo Antunes Vieira",conta:"2290418",cpf:"***.851.302-**",aum:12.9,auc:8.3,saldo:"R$ 190 mil",saldoN:.19,ass:"Marina Rocha",esc:"Beta Investimentos",entrada:"15/10/2026",taxa:"0,85%",cons:"17/10/2026",seg:"Private"},
    {nome:"Luciana Ferraz Duarte",conta:"3318006",cpf:"***.207.865-**",aum:11.5,auc:7.0,saldo:"R$ 1,2 MM",saldoN:1.2,ass:"Rafael Nunes",esc:"Gamma Capital",entrada:"19/06/2025",taxa:"0,90%",cons:"30/09/2026",seg:"Signature",aniv:"31/10"},
    {nome:"Roberto Siqueira Neto",conta:"5512083",cpf:"***.943.018-**",aum:9.8,auc:3.2,saldo:"R$ 180 mil",saldoN:.18,ass:"Lucas Prado",esc:"Ômega AAI",entrada:"03/10/2026",taxa:"0,70%",cons:"30/09/2026",seg:"Exclusive"},
    {nome:"Beatriz Almeida Rocha",conta:"1982256",cpf:"***.560.673-**",aum:8.4,auc:5.5,saldo:"R$ 640 mil",saldoN:.64,ass:"Pedro Alves",esc:"Escritório Alpha",entrada:"11/02/2025",taxa:"0,80%",cons:"30/09/2026",seg:"Signature"},
    {nome:"Thiago Monteiro Reis",conta:"4417730",cpf:"***.392.164-**",aum:7.2,auc:2.9,saldo:"R$ 90 mil",saldoN:.09,ass:"Bianca Torres",esc:"Delta Invest",entrada:"27/11/2024",taxa:"1,00%",cons:"30/09/2026",seg:"Exclusive",aniv:"05/11"},
    {nome:"Vinícius Prates Gomes",conta:"1129431",cpf:"***.483.712-**",aum:null,auc:3.8,saldo:"R$ 710 mil",saldoN:.71,ass:"Pedro Alves",esc:"Escritório Alpha",entrada:"14/08/2026",taxa:"0,80%",seg:"Signature"},
    {nome:"Sofia Carvalho Mendes",conta:"3364415",cpf:"***.746.183-**",aum:null,auc:3.4,saldo:"R$ 220 mil",saldoN:.22,ass:"Rafael Nunes",esc:"Gamma Capital",entrada:"22/09/2026",taxa:"0,90%",seg:"Signature",aniv:"12/11"},
    {nome:"Renata Bastos Pires",conta:"5530172",cpf:"***.271.458-**",aum:null,auc:2.6,saldo:"R$ 50 mil",saldoN:.05,ass:"Lucas Prado",esc:"Ômega AAI",entrada:"01/10/2026",taxa:"0,70%",seg:"Exclusive"},
    {nome:"André Calixto Barros",conta:"2275591",cpf:"***.016.529-**",aum:null,auc:5.1,saldo:"R$ 1,4 MM",saldoN:1.4,ass:"Marina Rocha",esc:"Beta Investimentos",entrada:"09/10/2026",taxa:"0,85%",seg:"Signature"}
  ];
  const byName = n => CLIENTS.find(c => c.nome === n);
  const mm = v => v == null ? null : "R$ " + v.toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1}) + " MM";
  const brl = v => (v < 0 ? "-R$ " : "R$ ") + Math.abs(v).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
  const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

  const NEG = [
    ["Ricardo Teixeira Lopes","Private",15600000,-48620.55,-36170.55,-12450.00,12450.00],
    ["Patrícia Moreira Sales","Signature",4100000,-31780.10,-31780.10,-11780.10,0],
    ["Thiago Monteiro Reis","Exclusive",2900000,-27415.90,-12415.90,-12415.90,-12415.90],
    ["Beatriz Almeida Rocha","Signature",5500000,-19870.00,0,0,0],
    ["Roberto Siqueira Neto","Exclusive",3200000,-15240.35,-15240.35,4759.65,4759.65],
    ["Sofia Carvalho Mendes","Signature",3400000,-12005.80,-12005.80,-12005.80,-12005.80],
    ["Renata Bastos Pires","Exclusive",2600000,-9860.42,-2360.42,0,0],
    ["Marcelo Antunes Vieira","Private",8300000,-8120.00,-8120.00,21000.00,21000.00],
    ["Luciana Ferraz Duarte","Signature",7000000,-6410.16,-6410.16,-6410.16,3589.84],
    ["André Calixto Barros","Signature",5100000,-5276.72,-5276.72,0,0]
  ];
  const VENC = [
    ["Helena Martins Prado","CDB Pós-fixado 110% CDI","XP Investimentos","28/10/2024","28/10/2026",1200000,1468900,"XP"],
    ["Ricardo Teixeira Lopes","LCA 95% CDI","Itaú Unibanco","04/11/2024","03/11/2026",800000,948200,"Open Finance"],
    ["Eduardo Brandão Costa","LCI 92% CDI","Bradesco","06/11/2025","06/11/2026",500000,546400,"Open Finance"],
    ["Patrícia Moreira Sales","CDB Prefixado 12,8% a.a.","BTG Pactual","10/11/2025","10/11/2026",300000,337200,"Open Finance"],
    ["Marcelo Antunes Vieira","CRA IPCA + 7,2% a.a.","XP Investimentos","12/11/2023","12/11/2026",650000,832300,"XP"],
    ["Fernanda Queiroz Lima","Debênture Incentivada IPCA + 6,1% a.a.","XP Investimentos","05/11/2021","16/11/2026",900000,1214000,"XP"],
    ["Luciana Ferraz Duarte","CDB 104% CDI","Santander","17/11/2025","17/11/2026",400000,446300,"Open Finance"],
    ["Roberto Siqueira Neto","COE S&P 500 Capital Protegido","XP Investimentos","18/11/2024","18/11/2026",250000,289400,"XP"],
    ["Beatriz Almeida Rocha","LCA 94% CDI","Banco Inter","20/11/2024","20/11/2026",150000,171600,"Open Finance"],
    ["Thiago Monteiro Reis","CDB 100% CDI","Banco do Brasil","24/11/2025","24/11/2026",150000,166900,"Open Finance"]
  ];
  const ANIV = ["Fernanda Queiroz Lima","Luciana Ferraz Duarte","Helena Martins Prado","Thiago Monteiro Reis","Patrícia Moreira Sales","Sofia Carvalho Mendes"];

  /* ================= INDICADORES ================= */
  const KPIS = [
    {id:"aum",map:"ind",t:"AuM total",s:"219 clientes consolidados",cur:"R$",n:"782",u:"MM",f:"XP 58% · Outras 42%"},
    {id:"ativos",t:"Clientes ativos",s:"Sob sua consultoria",n:"243",u:"clientes",f:"Termo de adesão aceito"},
    {id:"saldo",t:"Saldo disponível",s:"Disponível para aplicação",cur:"R$",n:"18,4",u:"MM",f:"Saldo em conta XP · D0"},
    {id:"neg",t:"Saldo negativo",s:"D0 · 10 clientes",cur:"R$",n:"-184,6",u:"mil",f:"Saldo em conta XP"},
    {id:"venc",map:"dir",t:"Vencimentos",s:"10 clientes",cur:"R$",n:"6,7",u:"MM",f:"Líquido · próx. 30 dias"},
    {id:"aniv",t:"Aniversariantes",s:"Próximos 30 dias",n:"14",u:"clientes",f:"Próximo 27/10"},
    {id:"desat",t:"Atualização das carteiras",s:"Últimos 2 meses",n:"72",u:"% atualizadas",f:"175 atualizadas · 68 desatualizadas"}
  ];
  let visible = new Set(KPIS.map(k => k.id));
  let openKpi = null;
  let vencFilter = null;
  const kpisEl = document.getElementById("kpis"), slot = document.getElementById("detailSlot");

  function renderKpis(){
    kpisEl.innerHTML = KPIS.filter(k => visible.has(k.id)).map(k =>
      `<button class="kpi" type="button" data-k="${k.id}"${k.id === "desat" ? ` data-st="${hubSt}"` : ""} aria-pressed="${openKpi === k.id}"${k.map ? ` data-map="${k.map}"` : ""}>
        <span class="t">${k.t}</span><span class="s">${k.s}</span>
        <span class="v">${k.cur ? `<span class="cur">${k.cur}</span>` : ""}<span class="n">${k.n}</span><span class="u">${k.u}</span></span>
        <span class="f">${k.f}</span></button>`).join("");
    const n = Math.max(1, Math.min(7, visible.size));kpisEl.classList.toggle("k7", n >= 7);
    if (window.innerWidth > 1100) kpisEl.style.gridTemplateColumns = `repeat(${n},minmax(0,1fr))`; else kpisEl.style.gridTemplateColumns = "";
    kpisEl.querySelectorAll(".kpi").forEach(b => b.addEventListener("click", () => b.dataset.k === "desat" ? desatCycle() : toggleKpi(b.dataset.k)));
  }
  function toggleKpi(id){ openKpi = openKpi === id ? null : id; vencFilter = null; renderKpis(); renderDetail(); }

  const X = '<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  function shell(title, sub, body, foot){
    return `<div class="detail" role="region" aria-label="${esc(title)}">
      <div class="detail-h"><div><h2>${title}</h2><p class="sub">${sub}</p></div><button class="close" type="button" aria-label="Fechar">${X}</button></div>
      ${body}
      <div class="detail-f"><small>${foot}</small><button class="btn-y" type="button" data-more>Ver lista completa</button></div></div>`;
  }
  const table = (heads, rows) => `<div class="tscroll"><table class="dt"><thead><tr>${heads.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;

  /* ================= ATUALIZAÇÃO DAS CARTEIRAS (últimos 2 meses) ================= */
  const DREF = new Date(2026,9,26);
  const INSTS = [["Itaú","Open Finance"],["BTG Pactual","PDF"],["Bradesco","PDF"],["Santander","Open Finance"],["Safra","PDF"],["Banco do Brasil","Open Finance"],["Banco Inter","Open Finance"],["Avenue","PDF"]];
  const hsh = s => { let h = 7; for (const ch of String(s)) h = (h*31 + ch.charCodeAt(0)) >>> 0; return h; };
  const addD = n => { const d = new Date(DREF); d.setDate(d.getDate() - n); return d.toLocaleDateString("pt-BR"); };
  /* base: os 14 clientes de exemplo da Home + clientes gerados para fechar os números do topo:
     243 clientes ativos, 219 consolidados (24 com consolidação pendente), AuM R$ 782 MM (XP 58% = R$ 453,6 MM),
     72% atualizados nos últimos 2 meses = 175 clientes; 28% = 68 desatualizados (dado XP ou externo com mais de 60 dias) */
  const TOT = 243, TOT_CONS = 219, TOT_AUM = 782, TOT_XP = 453.6, TOT_DES = Math.round(TOT * 0.28);
  let seed = 20261127; const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const NOMES = ["Ana","Bruno","Camila","Daniel","Eduarda","Felipe","Gabriela","Henrique","Isabela","João","Karina","Leonardo","Mariana","Nicolas","Olívia","Paulo","Rafaela","Samuel","Tatiana","Vitor","Yasmin","Gustavo","Larissa","Rodrigo","Juliana","Marcos","Patrícia","Diego","Letícia","Caio","Beatriz","Fábio","Renata","Otávio","Clara","Hugo","Lívia","Sérgio","Viviane","Alexandre"];
  const SOBR = ["Almeida","Barbosa","Cardoso","Dias","Esteves","Freitas","Gomes","Lacerda","Machado","Nogueira","Oliveira","Pacheco","Queiroz","Ribeiro","Siqueira","Teixeira","Vasconcelos","Azevedo","Bittencourt","Campos","Duarte","Fonseca","Guimarães","Leal","Moreira","Pires","Rezende","Sales","Tavares","Viana"];
  const ASS = ["Pedro Alves","Marina Rocha","Rafael Nunes","Bianca Torres","Lucas Prado"];
  const base = CLIENTS.map(c => ({c, pend: c.aum == null}));
  const nCons0 = base.filter(x => !x.pend).length, aum0 = base.reduce((t,x) => t + (x.pend ? 0 : x.c.aum), 0), xp0 = base.reduce((t,x) => t + (x.pend ? 0 : x.c.auc), 0);
  const nNew = TOT - base.length, nNewCons = TOT_CONS - nCons0;
  const w = Array.from({length:nNewCons}, () => Math.exp(rnd() * 2.2)), ws = w.reduce((a,b) => a + b, 0);
  const sh2 = Array.from({length:nNewCons}, () => 0.35 + rnd() * 0.5), shs = w.reduce((t,x,k) => t + x / ws * (TOT_AUM - aum0) * sh2[k], 0), kx = (TOT_XP - xp0) / shs;
  const usedNames = new Set(CLIENTS.map(c => c.nome));
  for (let k = 0; k < nNew; k++){
    let nome; do { nome = pick(NOMES) + " " + pick(SOBR) + " " + pick(SOBR); } while (usedNames.has(nome)); usedNames.add(nome);
    const cons = k < nNewCons, aum = cons ? Math.round(w[k] / ws * (TOT_AUM - aum0) * 10) / 10 : null;
    const auc = cons ? Math.min(aum, Math.round(aum * sh2[k] * kx * 10) / 10) : Math.round((0.4 + rnd() * 4) * 10) / 10;
    base.push({c:{nome, conta:String(1000000 + Math.floor(rnd() * 8999999)), ass:pick(ASS), aum, auc}, pend:!cons});
  }
  { /* fecha os totais exatos do topo: AuM R$ 782,0 MM e XP R$ 453,6 MM na Gorila */
    const cons = base.filter(x => !x.pend), sa = cons.reduce((t,x) => t + x.c.aum, 0), sx = cons.reduce((t,x) => t + x.c.auc, 0);
    const big = cons.slice(14 - 4).sort((a,b) => b.c.aum - a.c.aum)[0];
    big.c.aum = Math.round((big.c.aum + TOT_AUM - sa) * 10) / 10; big.c.auc = Math.round((big.c.auc + TOT_XP - sx) * 10) / 10; }
  /* idades: os 14 primeiros mantêm as do exemplo; os demais fecham 68 desatualizados */
  const age14E = [3,12,25,41,72,67,24,88,118,9,33,13,38,15], age14X = [0,1,2,5,9,14,64,33,68,75,11,4,1,28];
  const ages = base.map((x,i) => i < 14 ? {dExt: age14E[i] + (hsh(x.c.conta) % 3), dXP: age14X[(i*5) % 14]} : null);
  let need = TOT_DES - ages.filter(a => a && Math.max(a.dExt, a.dXP) > 60).length;
  const idx = base.map((_,i) => i).slice(14).sort(() => rnd() - .5), desSet = new Set(idx.slice(0, Math.max(0, need)));
  for (let i = 14; i < base.length; i++){
    const okA = () => rnd() < .45 ? Math.floor(rnd() * 31) : 31 + Math.floor(rnd() * 30);
    if (desSet.has(i)){ const old = 61 + Math.floor(rnd() * 90), r = rnd(); ages[i] = r < .45 ? {dExt: old, dXP: okA()} : r < .8 ? {dExt: okA(), dXP: old} : {dExt: old, dXP: 61 + Math.floor(rnd() * 40)}; }
    else ages[i] = {dExt: okA(), dXP: okA()};
  }
  const ATU = base.map((x,i) => {
    const c = x.c, h = hsh(c.conta), {dExt, dXP} = ages[i];
    const ni = 1 + h % 3, inst = Array.from({length:ni}, (_,k) => INSTS[(h >>> (k*3)) % INSTS.length]).filter((y,k,a) => a.findIndex(z => z[0] === y[0]) === k);
    const pend = x.pend;
    const drift = dXP <= 2 ? 0 : (() => { let d = ((h % 7) - 2) / 100 * Math.min(1, dXP / 30); if (dXP > 30 && Math.abs(d) < 0.015) d = (h % 2 ? 1 : -1) * (0.015 + (h % 5) / 200); return d; })(); /* a Gorila fica para trás quando o Equalizer não roda */
    const xpGor = pend ? null : c.auc;                                        /* XP na Gorila (entra no AuM do topo) */
    const xpReal = pend ? c.auc : Math.round(c.auc * (1 + drift) * 1000) / 1000;  /* Carteira Global (posição XP de hoje) */
    const ext = pend ? null : Math.round((c.aum - c.auc) * 10) / 10;
    return {c, dExt, dXP, inst, pend, xpReal, xpGor, ext, last: Math.min(dExt, dXP), desat: Math.max(dExt, dXP) > 60};
  });
  const N_DES = ATU.filter(r => r.desat).length, N_OK = ATU.length - N_DES, N_GRN = ATU.filter(r => r.dXP<=30 && r.dExt<=30).length;{const _K=KPIS.find(k=>k.id==="desat");if(_K){const _g=Math.round(N_GRN/ATU.length*100);_K.n=String(100-_g);_K.u="% desatualizadas";_K.f=`${ATU.length-N_GRN} com dados XP ou PDF > 30 dias · ${N_GRN} em dia`;}}
  let hubSt = 0;
  function desatCycle(){ hubSt = (hubSt + 1) % 3; const K = KPIS.find(k => k.id === "desat");
    const GP = Math.round(N_GRN / ATU.length * 100), DP = 100 - GP;
    if (hubSt === 2){ K.n = String(GP); K.u = "% em dia"; K.f = `${N_GRN} com dados XP e PDF ≤ 30 dias · verde`; }
    else { K.n = String(DP); K.u = "% desatualizadas"; K.f = `${ATU.length - N_GRN} com dados XP ou PDF > 30 dias · ${N_GRN} em dia`; }
    if (hubSt === 0){ desatFilter = null; if (openKpi === "desat") toggleKpi("desat"); else renderKpis(); return; }
    desatFilter = hubSt === 1 ? null : "grn";
    if (openKpi !== "desat") toggleKpi("desat"); else { renderKpis(); renderDetail(); } }
  let desatFilter = null, atuSort = {k:"dxp", dir:-1};
  const SV = {nome:r=>r.c.nome, conta:r=>String(r.c.conta), ass:r=>r.c.ass, dxp:r=>r.dXP, dext:r=>r.dExt, dif:r=>r.xpGor==null?-1:Math.abs(r.xpGor-r.xpReal)};
  const sortRows = L => { const f = SV[atuSort.k]; return L.slice().sort((a,b)=>{ const x=f(a), y=f(b); return (typeof x==="number"?x-y:String(x).localeCompare(String(y),"pt-BR"))*atuSort.dir; }); };
  const sh = (k,lab,sub,cls) => `<th class="srt ${cls||""}" aria-sort="${atuSort.k===k?(atuSort.dir>0?"ascending":"descending"):"none"}"><button type="button" class="sortbtn${atuSort.k===k?" on":""}" data-as="${k}">${lab}<span class="ar">${atuSort.k===k?(atuSort.dir>0?"▲":"▼"):"↕"}</span>${sub?`<small>${sub}</small>`:""}</button></th>`;
  const age = d => `<span class="age ${d <= 30 ? "ok" : d <= 60 ? "mid" : "old"}">${d === 0 ? "hoje" : d === 1 ? "há 1 dia" : `há ${d} dias`}</span>`;
  const mm2 = v => v == null ? '<span class="muted">—</span>' : "R$ " + v.toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1}) + " MM";
  function desatHTML(){
    const rows = ATU.filter(r => !desatFilter || (desatFilter === "grn" ? (r.dXP<=30 && r.dExt<=30) : desatFilter === "desat30" ? (Math.max(r.dXP,r.dExt)>30) : desatFilter === "atual" ? !r.desat : desatFilter === "desat" ? r.desat : desatFilter === "xp" ? (r.xpGor != null && Math.abs(r.xpGor - r.xpReal) >= 0.0005) : r.dExt > 60));
    const ok = N_OK;
    const sXP = ATU.reduce((s,r) => s + (r.pend ? 0 : r.xpReal), 0), sXG = ATU.reduce((s,r) => s + (r.xpGor || 0), 0), sEx = ATU.reduce((s,r) => s + (r.ext || 0), 0), dif = sXG - sXP;
    const pctI = sXG / (sXG + sEx) * 100;
    const f1 = v => v.toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1});
    const head = `<div class="atu-sum">
      <div class="atu-card"><small>Atualizadas nos últimos 2 meses</small><b>${ok} <em>de ${ATU.length}</em></b><div class="atu-bar"><i style="width:${ok/ATU.length*100}%"></i></div><span>${ATU.length-ok} desatualizadas: dado XP ou externo com mais de 60 dias</span></div>
      <div class="atu-card"><small>Na Gorila</small><b>R$ ${f1(sXG + sEx)} <em>MM</em></b><div class="atu-split"><i class="in" style="width:${pctI}%"></i><i class="ex" style="width:${100-pctI}%"></i></div><span><i class="dot in"></i>Interno XP R$ ${f1(sXG)} MM · <i class="dot ex"></i>Externo R$ ${f1(sEx)} MM</span></div>
      <div class="atu-card ${Math.abs(dif) >= 0.1 ? "warn" : ""}"><small>Conferência XP: Carteira Global × Gorila</small><b>${dif === 0 ? "Sem diferença" : (dif > 0 ? "+" : "−") + "R$ " + f1(Math.abs(dif)) + " <em>MM</em>"}</b><span>Carteira Global R$ ${f1(sXP)} MM · XP na Gorila R$ ${f1(sXG)} MM</span></div>
    </div>
    <div class="chips"><button class="chip" type="button" data-df="desat" aria-pressed="${desatFilter === "desat"}">Desatualizadas</button><button class="chip" type="button" data-df="ext" aria-pressed="${desatFilter === "ext"}">Externo há + de 60 dias</button><button class="chip" type="button" data-df="xp" aria-pressed="${desatFilter === "xp"}">XP diferente da Gorila</button><button class="chip-clear" type="button" data-df="">Limpar</button></div>`;
    return shell("Atualização das carteiras · últimos 2 meses","Quando cada carteira foi atualizada na Gorila. Dados externos vêm dos PDFs e do Open Finance das outras instituições; dados XP vêm da Carteira Global pelo Equalizer. A parte XP na Gorila é conferida com a Carteira Global de hoje.",
      head + `<div class="tscroll"><table class="dt atu-t"><thead>
        <tr class="grp"><th colspan="3"></th><th colspan="4" class="g-xp">Patrimônio interno XP</th><th colspan="3" class="g-ex">Patrimônio externo XP</th><th class="g-tt"></th></tr>
        <tr>${sh("nome","Cliente")}${sh("conta","Conta")}${sh("ass","Assessor responsável")}
        ${sh("dxp","Última atualização","dados XP","g-xp1")}<th>Patrimônio XP<small>Carteira Global</small></th><th>XP na Gorila</th>${sh("dif","Diferença","Gorila × Carteira Global")}
        ${sh("dext","Última atualização","PDF","g-ex1")}<th>Externo na Gorila</th><th>Instituições externas</th>
        <th class="g-tt1">Total na Gorila</th></tr></thead><tbody>${
        sortRows(rows).map(r => { const d = r.xpGor == null ? null : Math.round((r.xpGor - r.xpReal) * 1000) / 1000, mx = Math.max(r.dXP, r.dExt);
          return `<tr class="${mx > 60 ? "is-old" : mx > 30 ? "is-mid" : ""}"><td><b>${r.c.nome}</b></td><td>${r.c.conta}</td><td>${r.c.ass}</td>
          <td class="g-xp1"><div class="upd">${addD(r.dXP)}${age(r.dXP)}</div></td>
          <td>${mm2(r.xpReal)}</td><td>${r.pend ? '<span class="strong">Consolidação pendente</span>' : mm2(r.xpGor)}</td>
          <td>${d == null ? '<span class="muted">—</span>' : Math.abs(d) < 0.0005 ? '<span class="eq">Igual</span>' : `<span class="dif">${d > 0 ? "+" : "−"}R$ ${Math.abs(d) < 0.1 ? Math.round(Math.abs(d) * 1000).toLocaleString("pt-BR") + " mil" : Math.abs(d).toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1}) + " MM"}</span>`}</td>
          <td class="g-ex1"><div class="upd">${addD(r.dExt)}${age(r.dExt)}</div></td>
          <td>${mm2(r.ext)}</td>
          <td><div class="insts">${r.inst.map(x => `<span class="inst"><b>${x[0]}</b> ${x[1]}</span>`).join("")}</div></td>
          <td class="g-tt1"><b>${r.pend ? '<span class="muted">—</span>' : mm2(Math.round((r.xpGor + r.ext) * 10) / 10)}</b></td></tr>`; }).join("")}</tbody></table></div>
      <div class="atu-leg"><span><i class="lb mid"></i>Dados XP ou externos com 31 a 60 dias</span><span><i class="lb old"></i>Dados XP ou externos com mais de 60 dias</span></div>`,
      `Exibindo ${rows.length} de ${ATU.length} clientes · ${N_OK} atualizadas (${Math.round(N_OK/ATU.length*100)}%) e ${N_DES} desatualizadas (${Math.round(N_DES/ATU.length*100)}%) nos últimos 2 meses`);
  }

  function renderDetail(){
    if (!openKpi){ slot.innerHTML = ""; return; }
    let html = "";
    const top6 = CLIENTS.slice(0,6);
    if (openKpi === "aum"){
      html = shell("Detalhamento do AuM","Patrimônio consolidado por cliente, em todas as instituições. Clientes sem consolidação não entram no total.",
        `<div class="split" data-map="ind"><div class="bar"><i style="width:58%"></i></div>
          <div class="leg"><span><b>Na XP (AuC)</b> R$ 452,0 MM · 58%</span><span><b>Outras instituições</b> R$ 330,0 MM · 42%</span></div></div>` +
        table(["Cliente","Conta","AuM","AuC XP","% na XP","Escritório","Assessor","Última consolidação"],
          top6.map(c => `<tr><td>${c.nome}</td><td>${c.conta}</td><td>${mm(c.aum)}</td><td>${mm(c.auc)}</td><td>${Math.round(c.auc/c.aum*100)}%</td><td>${c.esc}</td><td>${c.ass}</td><td>${c.cons}</td></tr>`)),
        "Exibindo 6 de 219 clientes consolidados");
    } else if (openKpi === "ativos"){
      html = shell("Clientes ativos","Clientes com termo de adesão aceito e sem distrato, vinculados a você no modelo CaaS.",
        table(["Cliente","Conta XP","AuM","AuC XP","Entrada na consultoria"],
          top6.map(c => `<tr><td>${c.nome}</td><td>${c.conta}</td><td>${mm(c.aum)}</td><td>${mm(c.auc)}</td><td>${c.entrada}</td></tr>`)),
        "Exibindo 6 de 243 clientes");
    } else if (openKpi === "saldo"){
      const rows = ["Helena Martins Prado","Fernanda Queiroz Lima","Eduardo Brandão Costa","André Calixto Barros","Luciana Ferraz Duarte","Patrícia Moreira Sales"].map(byName);
      html = shell("Saldo disponível para aplicação","Saldo em conta na XP (D0), ordenado do maior para o menor. Saldo em outras instituições entra quando houver integração via API.",
        table(["Cliente","Conta","Saldo disponível"], rows.map(c => `<tr><td style="width:50%">${c.nome}</td><td>${c.conta}</td><td>${c.saldo}</td></tr>`)),
        "Exibindo 6 de 180 clientes com saldo");
    } else if (openKpi === "neg"){
      const cell = v => `<td class="${v < 0 ? "neg-soft" : ""}">${brl(v)}</td>`;
      html = shell("Saldo negativo","Clientes com saldo em conta XP negativo em D0, com a projeção de saldo para os próximos 3 dias úteis.",
        table(["Cliente","CPF","Segmento","Patrimônio XP","Saldo disponível","Última atualização","Saldo projetado D+1","Saldo projetado D+2","Saldo projetado D+3"],
          NEG.map(r => { const c = byName(r[0]); return `<tr><td>${r[0]}</td><td>${c.cpf}</td><td>${r[1]}</td><td>${brl(r[2])}</td><td class="neg">${brl(r[3])}</td><td>26/10/2026 08:37</td>${cell(r[4])}${cell(r[5])}${cell(r[6])}</tr>`; })),
        "Exibindo 10 de 10 clientes");
    } else if (openKpi === "venc"){
      const rows = VENC.filter(r => !vencFilter || r[7] === vencFilter);
      html = shell("Vencimentos","Ativos que vencem nos próximos 30 dias. Open Finance = posições em outras instituições; XP = posições na XP.",
        `<div class="chips"><button class="chip" type="button" data-vf="Open Finance" aria-pressed="${vencFilter === "Open Finance"}">Open Finance</button><button class="chip" type="button" data-vf="XP" aria-pressed="${vencFilter === "XP"}">XP</button><button class="chip-clear" type="button" data-vf="">Limpar</button></div>` +
        table(["Cliente","CPF","Segmento","Ativo","Instituição","Data Aplicação","Data Vencimento","Valor Aplicado","Valor Líquido","Origem"],
          rows.map(r => { const c = byName(r[0]); return `<tr><td>${r[0]}</td><td>${c.cpf}</td><td>${c.seg}</td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td>${r[4]}</td><td>${brl(r[5])}</td><td>${brl(r[6])}</td><td><span class="origin">${r[7]}</span></td></tr>`; })),
        `Exibindo ${rows.length} de 10 vencimentos`);
    } else if (openKpi === "aniv"){
      html = shell("Aniversariantes · próximos 30 dias","Ordenados pela data mais próxima",
        table(["Cliente","Conta","AuM","Assessor responsável","Escritório","Aniversário"],
          ANIV.map(n => { const c = byName(n); return `<tr><td>${c.nome}</td><td>${c.conta}</td><td>${c.aum == null ? '<span class="strong">Consolidação pendente</span>' : mm(c.aum)}</td><td>${c.ass}</td><td>${c.esc}</td><td>${c.aniv}</td></tr>`; })),
        "Exibindo 6 de 14 clientes");
    } else if (openKpi === "desat"){
      html = desatHTML();
    }
    slot.innerHTML = html;
    const DIRCOLS = {aum:["AuM","AuC XP","Última consolidação"], venc:["Ativo","Instituição","Valor Aplicado","Data Vencimento"]}[openKpi];
    if (DIRCOLS){
      const t = slot.querySelector("table.dt"), ths = [...t.tHead.rows[0].cells];
      ths.forEach((th,i) => { if (DIRCOLS.includes(th.textContent.trim())){ th.dataset.map = "dir"; [...t.tBodies[0].rows].forEach(r => r.cells[i] && (r.cells[i].dataset.map = "dir")); } });
    }
    slot.querySelector(".close").addEventListener("click", () => toggleKpi(openKpi));
    slot.querySelector("[data-more]").addEventListener("click", () => document.getElementById("carteira").scrollIntoView({behavior:"smooth",block:"start"}));
    slot.querySelectorAll("[data-df]").forEach(b => b.addEventListener("click", () => { const v = b.dataset.df; desatFilter = v === "" ? null : (desatFilter === v ? null : v); renderDetail(); }));
    slot.querySelectorAll("[data-as]").forEach(b => b.addEventListener("click", () => { const k = b.dataset.as; atuSort = atuSort.k === k ? {k, dir:-atuSort.dir} : {k, dir:(k==="nome"||k==="ass"||k==="conta")?1:-1}; renderDetail(); }));
    slot.querySelectorAll("[data-vf]").forEach(b => b.addEventListener("click", () => {
      const v = b.dataset.vf; vencFilter = v === "" ? null : (vencFilter === v ? null : v); renderDetail();
    }));
  }

  /* Personalizar indicadores */
  const custMenu = document.getElementById("custMenu");
  KPIS.forEach(k => {
    const l = document.createElement("label");
    l.innerHTML = `<input type="checkbox" checked data-id="${k.id}"> ${k.t}`;
    custMenu.appendChild(l);
  });
  custMenu.addEventListener("change", e => {
    const id = e.target.dataset.id; if (!id) return;
    if (e.target.checked) visible.add(id); else { if (visible.size === 1){ e.target.checked = true; return; } visible.delete(id); if (openKpi === id){ openKpi = null; renderDetail(); } }
    renderKpis();
  });

  /* Menus */
  function bindMenu(btnId, menuId){
    const b = document.getElementById(btnId), m = document.getElementById(menuId);
    b.addEventListener("click", e => { e.stopPropagation(); const open = m.classList.contains("hidden"); closeMenus(); if (open){ m.classList.remove("hidden"); b.setAttribute("aria-expanded","true"); } });
    m.addEventListener("click", e => e.stopPropagation());
    m.querySelectorAll("button").forEach(x => x.addEventListener("click", closeMenus));
  }
  function closeMenus(){ document.querySelectorAll(".menu").forEach(m => m.classList.add("hidden")); document.querySelectorAll("[aria-expanded]").forEach(b => b.setAttribute("aria-expanded","false")); }
  document.addEventListener("click", closeMenus);
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeMenus(); });
  bindMenu("ordensBtn","ordensMenu"); bindMenu("consBtn","consMenu"); bindMenu("custBtn","custMenu"); bindMenu("colBtn","colMenu");

  /* ================= GRÁFICO ================= */
  const MONTHS = ["OUT 2025","NOV 2025","DEZ 2025","JAN 2026","FEV 2026","MAR 2026","ABR 2026","MAI 2026","JUN 2026","JUL 2026","AGO 2026","SET 2026"];
  const VALS = [628,640,652,675,679,688,702,715,728,741,755,782];
  (function chart(){
    const W = 640, H = 250, L = 30, B = 34, T = 16, max = 800, iw = W - L - 6, ih = H - B - T, step = iw / VALS.length, bw = step * 0.62;
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolução do AuM em 12 meses">`;
    [0,200,400,600,800].forEach(v => { const y = T + ih - v/max*ih; s += `<text class="ax" x="${L-8}" y="${y+3}" text-anchor="end">${v}</text>`; });
    VALS.forEach((v,i) => {
      const x = L + i*step + (step-bw)/2, h = v/max*ih, y = T + ih - h, last = i === VALS.length-1;
      s += `<rect class="b${last ? " last" : ""}" x="${x}" y="${y}" width="${bw}" height="${h}" rx="4" data-i="${i}"/>`;
      s += `<text class="vl" x="${x+bw/2}" y="${y-5}">${v}</text>`;
      const [m,yy] = MONTHS[i].split(" ");
      s += `<text class="xl" x="${x+bw/2}" y="${H-B+14}">${m}</text><text class="xl" x="${x+bw/2}" y="${H-B+25}">${yy}</text>`;
    });
    s += `</svg><div class="tip hidden" id="tip"></div>`;
    const el = document.getElementById("chart"); el.innerHTML = s;
    const tip = document.getElementById("tip"), svg = el.querySelector("svg");
    el.querySelectorAll("rect.b").forEach(r => {
      r.addEventListener("mouseenter", () => {
        const i = +r.dataset.i, pr = i ? ((VALS[i]-VALS[i-1])/VALS[i-1]*100) : null;
        tip.innerHTML = `<b>${MONTHS[i].toLowerCase().replace(/^\w/,c=>c.toUpperCase())}</b> · R$ ${VALS[i].toLocaleString("pt-BR")} MM${pr != null ? ` · ${pr >= 0 ? "+" : ""}${pr.toFixed(1).replace(".",",")}% m/m` : ""}`;
        const sb = svg.getBoundingClientRect(), rb = r.getBoundingClientRect(), eb = el.getBoundingClientRect();
        tip.style.left = (rb.left - eb.left + rb.width/2) + "px"; tip.style.top = (rb.top - eb.top - 14) + "px"; tip.classList.remove("hidden");
      });
      r.addEventListener("mouseleave", () => tip.classList.add("hidden"));
    });
  })();

  /* ================= COMPOSIÇÃO ================= */
  const COMP = {
    esc:[["Escritório Alpha",265.9,34],["Beta Investimentos",187.7,24],["Gamma Capital",148.6,19],["Delta Invest",101.7,13],["Ômega AAI",78.2,10]],
    faixa:[["Acima de R$ 10 MM",412.6,53],["Entre R$ 5 MM e R$ 10 MM",214.3,27],["Entre R$ 1 MM e R$ 5 MM",131.8,17],["Abaixo de R$ 1 MM",23.3,3]]
  };
  function renderComp(g){
    const el = document.getElementById("comp");
    el.innerHTML = COMP[g].map(([n,v,p]) => `<div class="row"><span class="nm">${n}</span><span class="vv">R$ ${v.toLocaleString("pt-BR",{minimumFractionDigits:1})} MM · <b>${p}%</b></span><span class="tr"><i style="width:0"></i></span></div>`).join("");
    requestAnimationFrame(() => el.querySelectorAll(".tr i").forEach((i,k) => i.style.width = COMP[g][k][2] + "%"));
  }
  document.querySelectorAll(".seg button").forEach(b => b.addEventListener("click", () => {
    document.querySelectorAll(".seg button").forEach(x => x.setAttribute("aria-pressed", x === b)); renderComp(b.dataset.g);
  }));
  renderComp("esc");

  /* ================= MINHA CARTEIRA ================= */
  const COLS = [
    {k:"cliente",h:"Cliente"},{k:"cpf",h:"CPF"},{k:"aum",h:"AuM"},{k:"auc",h:"AuC XP"},{k:"saldo",h:"Saldo disponível"},
    {k:"ass",h:"Assessor"},{k:"esc",h:"Escritório"},{k:"entrada",h:"Entrada CaaS"},{k:"taxa",h:"Taxa adm."}
  ];
  let hiddenCols = new Set(), sortK = null, sortDir = 1;
  const F = {esc:new Set(),ass:new Set(),faixa:new Set(),cons:new Set(),entrada:null,q:""};
  const FAIXAS = [["> R$ 10 MM",c => c.aum > 10],["R$ 5 MM a R$ 10 MM",c => c.aum > 5 && c.aum <= 10],["R$ 1 MM a R$ 5 MM",c => c.aum > 1 && c.aum <= 5],["< R$ 1 MM",c => c.aum != null && c.aum <= 1]];
  const ENTRADAS = [["Últimos 30 dias",30],["Últimos 90 dias",90],["Últimos 12 meses",365],["Mais de 12 meses",-365]];
  const REF = new Date(2026,9,26);
  const parse = d => { const [a,b,c] = d.split("/"); return new Date(+c,+b-1,+a); };
  const DDS = {
    esc:{label:"Escritório",opts:[...new Set(CLIENTS.map(c => c.esc))]},
    ass:{label:"Assessor",opts:[...new Set(CLIENTS.map(c => c.ass))].sort()},
    faixa:{label:"Faixa de AuM",opts:FAIXAS.map(f => f[0])},
    cons:{label:"Consolidação",opts:["Consolidado","Consolidação pendente"]},
    entrada:{label:"Data de entrada",opts:ENTRADAS.map(e => e[0]),single:true}
  };
  const chev = '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg>';
  document.querySelectorAll(".dd").forEach(dd => {
    const f = dd.dataset.f, cfg = DDS[f];
    dd.innerHTML = `<button type="button" aria-haspopup="true" aria-expanded="false"><span>${cfg.label}</span>${chev}</button>
      <div class="menu hidden">${cfg.opts.map(o => `<label><input type="${cfg.single ? "radio" : "checkbox"}" name="dd-${f}" value="${esc(o)}"> ${o}</label>`).join("")}</div>`;
    const b = dd.querySelector("button"), m = dd.querySelector(".menu");
    b.addEventListener("click", e => { e.stopPropagation(); const open = m.classList.contains("hidden"); closeMenus(); if (open){ m.classList.remove("hidden"); b.setAttribute("aria-expanded","true"); } });
    m.addEventListener("click", e => e.stopPropagation());
    m.addEventListener("change", e => {
      if (cfg.single) F[f] = e.target.value; else e.target.checked ? F[f].add(e.target.value) : F[f].delete(e.target.value);
      updateDD(); renderTable();
    });
  });
  function updateDD(){
    document.querySelectorAll(".dd").forEach(dd => {
      const f = dd.dataset.f, cfg = DDS[f], b = dd.querySelector("button > span");
      const n = cfg.single ? (F[f] ? 1 : 0) : F[f].size;
      b.textContent = cfg.single ? (F[f] || cfg.label) : (n ? `${cfg.label} (${n})` : cfg.label);
      dd.querySelector("button").classList.toggle("active", n > 0);
    });
  }
  const colMenu = document.getElementById("colMenu");
  COLS.forEach(c => { if (c.k === "cliente") return; const l = document.createElement("label"); l.innerHTML = `<input type="checkbox" checked value="${c.k}"> ${c.h}`; colMenu.appendChild(l); });
  colMenu.addEventListener("change", e => { e.target.checked ? hiddenCols.delete(e.target.value) : hiddenCols.add(e.target.value); renderTable(); });

  function filtered(){
    const q = F.q.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"");
    let rows = CLIENTS.filter(c => {
      if (q){ const hay = (c.nome + " " + c.conta + " " + c.cpf).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,""); if (!hay.includes(q)) return false; }
      if (F.esc.size && !F.esc.has(c.esc)) return false;
      if (F.ass.size && !F.ass.has(c.ass)) return false;
      if (F.faixa.size && !FAIXAS.some(([n,fn]) => F.faixa.has(n) && fn(c))) return false;
      if (F.cons.size){ const st = c.aum == null ? "Consolidação pendente" : "Consolidado"; if (!F.cons.has(st)) return false; }
      if (F.entrada){ const d = ENTRADAS.find(e => e[0] === F.entrada)[1], age = (REF - parse(c.entrada)) / 864e5; if (d > 0 ? age > d : age <= -d) return false; }
      return true;
    });
    if (sortK){
      const val = c => ({cliente:c.nome,cpf:c.cpf,aum:c.aum ?? -1,auc:c.auc,saldo:c.saldoN,ass:c.ass,esc:c.esc,entrada:parse(c.entrada).getTime(),taxa:parseFloat(c.taxa.replace(",","."))}[sortK]);
      rows = rows.slice().sort((a,b) => { const x = val(a), y = val(b); return (x > y ? 1 : x < y ? -1 : 0) * sortDir; });
    }
    return rows;
  }
  function cell(c,k){
    switch(k){
      case "cliente": return `<td class="cn"><b>${c.nome.toUpperCase()}</b><small>${c.conta}</small></td>`;
      case "cpf": return `<td>${c.cpf}</td>`;
      case "aum": return `<td>${c.aum == null ? '<span class="pend">Consolidação pendente</span>' : mm(c.aum)}</td>`;
      case "auc": return `<td>${mm(c.auc)}</td>`;
      case "saldo": return `<td>${c.saldo}</td>`;
      case "ass": return `<td>${c.ass}</td>`;
      case "esc": return `<td>${c.esc}</td>`;
      case "entrada": return `<td>${c.entrada}</td>`;
      case "taxa": return `<td>${c.taxa}</td>`;
    }
  }
  function renderTable(){
    const cols = COLS.filter(c => !hiddenCols.has(c.k)), rows = filtered();
    const t = document.getElementById("ct");
    t.tHead.innerHTML = `<tr>${cols.map(c => `<th data-k="${c.k}">${c.h}${sortK === c.k ? `<span class="ar">${sortDir > 0 ? "▲" : "▼"}</span>` : ""}</th>`).join("")}</tr>`;
    t.tBodies[0].innerHTML = rows.length ? rows.map(c => `<tr>${cols.map(k => cell(c,k.k)).join("")}</tr>`).join("") : `<tr class="empty"><td colspan="${cols.length}">Nenhum cliente encontrado com os filtros aplicados.</td></tr>`;
    t.tHead.querySelectorAll("th").forEach(th => th.addEventListener("click", () => { const k = th.dataset.k; if (sortK === k) sortDir = -sortDir; else { sortK = k; sortDir = 1; } renderTable(); }));
    const filteredOn = F.q || F.esc.size || F.ass.size || F.faixa.size || F.cons.size || F.entrada;
    const total = filteredOn ? rows.length : 243, ps = +document.getElementById("psize").value, pages = Math.max(1, Math.ceil(total / ps));
    document.getElementById("prange").textContent = rows.length ? `1 a ${rows.length} de ${total}` : `0 de 0`;
    document.getElementById("ppage").textContent = `Página 1 de ${pages}`;
    document.getElementById("pnext").disabled = pages <= 1;
  }
  document.getElementById("fq").addEventListener("input", e => { F.q = e.target.value; renderTable(); });
  document.getElementById("psize").addEventListener("change", renderTable);
  document.getElementById("fclear").addEventListener("click", () => {
    F.esc.clear(); F.ass.clear(); F.faixa.clear(); F.cons.clear(); F.entrada = null; F.q = "";
    document.getElementById("fq").value = ""; document.querySelectorAll(".dd input").forEach(i => i.checked = false); updateDD(); renderTable();
  });
  document.getElementById("gsearch").addEventListener("keydown", e => {
    if (e.key !== "Enter") return;
    F.q = e.target.value; document.getElementById("fq").value = F.q; renderTable();
    document.getElementById("carteira").scrollIntoView({behavior:"smooth",block:"start"});
  });
  document.getElementById("dl").addEventListener("click", () => {
    const cols = COLS.filter(c => !hiddenCols.has(c.k)), rows = filtered();
    const val = (c,k) => ({cliente:c.nome+" ("+c.conta+")",cpf:c.cpf,aum:c.aum == null ? "Consolidação pendente" : mm(c.aum),auc:mm(c.auc),saldo:c.saldo,ass:c.ass,esc:c.esc,entrada:c.entrada,taxa:c.taxa}[k]);
    const csv = [cols.map(c => c.h).join(";")].concat(rows.map(r => cols.map(c => `"${val(r,c.k)}"`).join(";"))).join("\n");
    try { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿"+csv],{type:"text/csv"})); a.download = "minha-carteira.csv"; document.body.appendChild(a); a.click(); a.remove(); } catch(_){}
  });

  const mt = document.getElementById("mapToggle");
  try { const v = localStorage.getItem("mapaIntegracao"); if (v === "0"){ mt.checked = false; document.body.classList.remove("map"); } } catch(_){}
  mt.addEventListener("change", () => { document.body.classList.toggle("map", mt.checked); try { localStorage.setItem("mapaIntegracao", mt.checked ? "1" : "0"); } catch(_){} });
  window.addEventListener("resize", renderKpis);
  renderKpis(); renderDetail(); updateDD(); renderTable();
})();

}
