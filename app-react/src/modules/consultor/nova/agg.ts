// @ts-nocheck
/* Relatório de agregação do Novo caso (WSTEP[3.8] da V6_23).
 * Cópia fiel das funções da V6_23 que montam o HTML das seções: insights (insHTML), rebalanceamento
 * (rebalRows, setTarget), fronteira eficiente de Markowitz (mkHTML), relatório estratégico (stratHTML) e
 * o arquivo baixado (buildReportFile). O código foi mantido como na V6 (só o contexto W vem do assistente
 * React), por isso não passa pela checagem de tipos. As regras e textos são os da V6_23, sem mudanças. */
import { INST } from "../data";
import { CLS_COLOR } from "./confDados";
import { donut3d, esc, fmtMoney, fmtN, fmtShort, instIconHtml, pct1, shade, sumA } from "./conf";
import type { Wiz } from "./tipos";

let W: Wiz = null as unknown as Wiz;
/** Liga as funções ao assistente atual (o W da V6). */
export function usarW(w: Wiz) { W = w; }
/* eslint-disable @typescript-eslint/no-explicit-any */
export let INS: any[] = [];
export let mkR: any = null;
let mkHTML: () => string;
const CUR_LBL={BRL:'Real (BRL)',USD:'Dólar (USD)',EUR:'Euro (EUR)',GBP:'Libra (GBP)',CHF:'Franco suíço (CHF)',JPY:'Iene (JPY)',CAD:'Dólar canadense (CAD)',AUD:'Dólar australiano (AUD)'};
const CUR_COL={BRL:'#2f6fd6',USD:'#e9c92b',EUR:'#7a4fd0',GBP:'#c94f7c',CHF:'#d6453a',JPY:'#5fd08f',CAD:'#e8893a',AUD:'#3c8fa6'};
const curOf=a=>{const m=((a.nome||'')+' '+(a.cod||'')).match(/\b(USD|EUR|GBP|CHF|JPY|CAD|AUD)\b/i);if(m)return m[1].toUpperCase();return a.classe==='Offshore'||a.classe==='ETFs'&&/usd/i.test(a.nome||'')?'USD':'BRL';};
let chN=0;
const yS=v=>v>=1e6?(v/1e6).toLocaleString('pt-BR',{maximumFractionDigits:1})+' mi':v>=1e3?Math.round(v/1e3).toLocaleString('pt-BR')+' mil':Math.round(v).toLocaleString('pt-BR');
function barChart(o){
  const n=o.cats.length;if(!n)return '<div class="empty">Sem dados para este gráfico.</div>';
  const id='ch'+(++chN),VW=560,H=280,pl=62,pr=o.line?42:12,pt=14,pb=64,iw=VW-pl-pr,ih=H-pt-pb;
  const sum=i=>o.series.reduce((s,se)=>s+(+se.v[i]||0),0);
  const top=Math.max(1,...o.cats.map((_,i)=>o.stacked?sum(i):Math.max(...o.series.map(se=>+se.v[i]||0)))),max=top*1.1;
  const y=v=>pt+ih*(1-v/max),step=iw/n,gw=Math.min(step*0.64,72),bw=o.stacked?gw:gw/o.series.length;
  let s=`<svg viewBox="0 0 ${VW} ${H}" class="chsvg" role="img" aria-label="${esc(o.label||'Gráfico')}"><defs><filter id="${id}f" x="-10%" y="-10%" width="130%" height="130%"><feDropShadow dx="2" dy="3" stdDeviation="2.5" flood-color="#000" flood-opacity=".35"/></filter>${o.series.map((se,k)=>`<linearGradient id="${id}g${k}" x1="0" x2="1" y1="0" y2="0">${se.grad?`<stop offset="0" stop-color="${se.grad[0]}"/><stop offset=".5" stop-color="${se.grad[1]}"/><stop offset="1" stop-color="${se.grad[2]}"/>`:`<stop offset="0" stop-color="${shade(se.c,1.3)}"/><stop offset=".4" stop-color="${se.c}"/><stop offset="1" stop-color="${shade(se.c,.6)}"/>`}</linearGradient>`).join('')}</defs>`;
  for(let g=0;g<=4;g++){const v=top*g/4,yy=y(v);s+=`<line x1="${pl}" x2="${VW-pr}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" class="chgrid-l"/><text x="${pl-6}" y="${(yy+3.5).toFixed(1)}" text-anchor="end" class="chax">${(o.yfmt||yS)(v)}</text>`;}
  s+=`<g filter="url(#${id}f)">`;
  o.cats.forEach((c,i)=>{const x0=pl+i*step+(step-gw)/2;let base=0;
    o.series.forEach((se,k)=>{const v=+se.v[i]||0;if(v<=0)return;const x=o.stacked?x0:x0+k*bw,w=bw-(o.stacked?0:3),y1=o.stacked?y(base+v):y(v),y2=o.stacked?y(base):y(0),h=Math.max(1,y2-y1);
      s+=`<rect x="${x.toFixed(1)}" y="${y1.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="url(#${id}g${k})"${se.stroke?` stroke="${se.stroke}" stroke-width="1.6"`:''}><title>${esc(c)} · ${esc(se.n)}: ${(o.tfmt||fmtMoney)(v)}</title></rect><rect x="${x.toFixed(1)}" y="${y1.toFixed(1)}" width="${w.toFixed(1)}" height="${Math.min(3,h).toFixed(1)}" fill="#fff" opacity=".3" pointer-events="none"/>`;
      if(o.stacked)base+=v;});});
  s+='</g>';
  o.cats.forEach((c,i)=>{const cx=(pl+i*step+step/2).toFixed(1),ly=H-pb+14,lab=String(c).length>16?String(c).slice(0,15)+'…':String(c);s+=`<text x="${cx}" y="${ly}" text-anchor="end" transform="rotate(-28 ${cx} ${ly})" class="chax">${esc(lab)}<title>${esc(c)}</title></text>`;});
  if(o.line){const pts=o.line.v.map((v,i)=>[pl+i*step+step/2,pt+ih*(1-Math.min(100,v)/100)]);
    s+=`<polyline points="${pts.map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).join(' ')}" fill="none" stroke="${o.line.c}" stroke-width="2.5" stroke-linejoin="round"/>`+pts.map((p,i)=>`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4" fill="${o.line.c}" stroke="var(--panel2)" stroke-width="2"><title>${esc(o.cats[i])} · ${esc(o.line.n)}: ${pct1(o.line.v[i],100)}</title></circle>`).join('');
    for(let g=0;g<=4;g++){const yy=pt+ih*(1-g/4);s+=`<text x="${VW-pr+6}" y="${(yy+3.5).toFixed(1)}" class="chax">${g*25}%</text>`;}}
  s+='</svg>';
  return s+`<div class="chleg">${o.series.map(se=>`<span><i style="background:${se.grad?`linear-gradient(90deg,${se.grad.join(',')})`:se.c}${se.stroke?`;box-shadow:inset 0 0 0 1.5px ${se.stroke}`:''}"></i>${esc(se.n)}</span>`).join('')}${o.line?`<span><i class="ln" style="background:${o.line.c}"></i>${esc(o.line.n)}</span>`:''}</div>`;
}
const GROUP_OF={'Renda fixa':'Renda fixa','Renda variável · Ações':'Ações','Fundos de investimento':'Fundos e previdência','Previdência':'Fundos e previdência','Offshore':'Internacional','ETFs':'Internacional','Fundos imobiliários':'Imobiliário','Caixa':'Caixa'};
const GROUPS=['Renda fixa','Fundos e previdência','Ações','Internacional','Imobiliário','Caixa','Outros'];

function insHTML(part?: string): string{
  const C=W.conf,A=C.assets,tot=sumA(A),finA=A.filter(a=>!['Imóveis','Participações'].includes(a.classe)),fin=sumA(finA)||1;
  const share=(list)=>sumA(list)/(tot||1)*100,P=v=>v.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+'%';
  const by=(L,f)=>{const m={};L.forEach(a=>{const k=f(a);m[k]=(m[k]||0)+(+a.total||0);});return Object.entries(m).sort((x,y)=>y[1]-x[1]);};
  const I=[];
  const cls=by(A,a=>a.classe);
  if(cls[0]&&cls[0][1]/tot>0.5)I.push(['alta','Concentração por classe',`${cls[0][0]} concentra ${P(cls[0][1]/tot*100)} do patrimônio`,'Mais da metade numa única classe aumenta a dependência de um só fator de risco. Vale redistribuir parte conforme o perfil do cliente.']);
  const ins=by(A,a=>a.inst);
  if(ins[0]&&ins[0][1]/tot>0.4)I.push(['media','Concentração por instituição',`${INST[ins[0][0]].n} concentra ${P(ins[0][1]/tot*100)}`,'Muita custódia e emissão num só grupo eleva o risco de crédito e operacional. Distribuir entre emissores reduz a exposição.']);
  const bank=A.filter(a=>/^(CDB|LCI|LCA|LCD|RDB|LIG)\b/i.test(a.nome));
  const exc=by(bank,a=>a.inst).map(([k,v])=>[k,v-250000]).filter(x=>x[1]>0);
  if(exc.length){const s=exc.reduce((t,x)=>t+x[1],0);I.push(['alta','Garantia do FGC',`${fmtMoney(s)} em CDB, LCI e LCA acima da cobertura do FGC`,`O FGC cobre até R$ 250 mil por CPF e por instituição, com teto de R$ 1 milhão a cada 4 anos. Excedente: ${exc.map(([k,v])=>`${INST[k].n} ${fmtMoney(v)}`).join(', ')}.`]);}
  const big=A.filter(a=>(+a.total||0)/tot>0.1).sort((x,y)=>y.total-x.total);
  if(big.length)I.push(['media','Ativo individual',`${big[0].nome} representa ${P(big[0].total/tot*100)}`,big.length>1?`Outros ${big.length-1} ativo(s) também passam de 10% do patrimônio. Avalie limites por ativo.`:'Um único ativo acima de 10% pede limite de concentração.']);
  const intl=share(A.filter(a=>GROUP_OF[a.classe]==='Internacional'));
  I.push(intl<10?['info','Diversificação internacional',`Só ${P(intl)} no exterior`,'Exposição a outras moedas e mercados reduz a dependência do risco Brasil.']:intl>30?['media','Diversificação internacional',`${P(intl)} no exterior`,'Exposição alta ao dólar: confira se o cliente tem despesas em moeda forte que justifiquem.']:['ok','Diversificação internacional',`${P(intl)} no exterior`,'Dentro da faixa usual de 10% a 30% para perfis moderados e arrojados.']);
  const acoes=share(A.filter(a=>a.classe==='Renda variável · Ações'));
  if(acoes<10)I.push(['info','Renda variável local',`Ações somam ${P(acoes)}`,'Abaixo da faixa de 15% de uma carteira moderada. Se o horizonte permitir, há espaço para aumentar com fundos de ações ou ETFs.']);
  const caixa=share(A.filter(a=>a.classe==='Caixa'));
  if(caixa<3)I.push(['media','Reserva de liquidez',`${P(caixa)} em caixa ou liquidez diária`,'Recomenda-se manter uma reserva para emergências e oportunidades, em ativos de liquidez diária.']);
  const rf=A.filter(a=>a.classe==='Renda fixa'),rft=sumA(rf);
  const yrs=by(rf.filter(a=>/20\d{2}/.test(a.nome)),a=>a.nome.match(/20\d{2}/)[0]);
  if(yrs[0]&&rft&&yrs[0][1]/rft>0.25)I.push(['info','Vencimentos',`${fmtMoney(yrs[0][1])} vencem em ${yrs[0][0]}`,`São ${P(yrs[0][1]/rft*100)} da renda fixa no mesmo ano. Escalonar vencimentos reduz o risco de reinvestir tudo numa taxa ruim.`]);
  const low=A.reduce((s,a)=>s+Object.keys(a.low||{}).length,0),noId=A.filter(a=>!a.cnpj&&!a.isin).length;
  if(low||noId)I.push(['media','Qualidade dos dados',low?`${low} campo(s) com leitura de baixa confiança`:`${noId} ativo(s) sem CNPJ nem ISIN`,`${low?'Corrija os campos em vermelho antes de enviar. ':''}${noId?`${noId} ativo(s) sem CNPJ nem ISIN dificultam a conciliação automática.`:''}`]);
  if(!I.length)I.push(['ok','Carteira equilibrada','Nenhum ponto de atenção encontrado','A distribuição atual não dispara nenhuma das regras de concentração.']);
  const lvl={alta:'Prioridade alta',media:'Atenção',info:'Oportunidade',ok:'Em dia'};
  const tg=tgtVals();
  const rows=rebalRows();
  const MKT=[
    ['info','Cenário global e geopolítica','Conflitos e sanções elevam a volatilidade.','Tensões geopolíticas, guerras e sanções aumentam a aversão a risco, pressionam o dólar e as commodities. Exposição internacional e ativos de proteção (dólar, ouro) ajudam a diluir o risco local.'],
    ['info','Política e juros nos EUA','Fed e tarifas movem as bolsas.','Decisões de presidentes e do Fed sobre juros e tarifas comerciais afetam bolsas globais, o câmbio e os fluxos para mercados emergentes. Acompanhe a parcela internacional e o hedge cambial da carteira.']
  ];
  const ALL=MKT.map(m=>['mkt'].concat(m)).concat(I.map(x=>['carteira'].concat(x)));
  INS=ALL;
  const srcTxt=s=>s==='mkt'?'Mercado hoje':'Sua carteira';
  const cardsHTML=`<h2>Insights para balancear a carteira</h2><p class="sub">Dicas do mercado atual e leituras automáticas da carteira. Passe o mouse para um resumo e toque no card para abrir.</p>
  <div class="insgrid2">${ALL.map((a,ix)=>{const src=a[0],t=a[2],b=a[3];return `<button type="button" class="inscard" data-insopen="${ix}" title="${esc(b)}"><span class="inscard-src ${src}">${srcTxt(src)}</span><b class="inscard-tt">${esc(t)}</b><span class="inscard-hint">${esc(b)}</span></button>`;}).join('')}</div>`;
  const rebHTML=`  <div class="rebhead" style="margin-top:0"><div><h2>Rebalanceamento sugerido</h2><p class="sub">Defina a alocação-alvo de cada grupo. Marque <b>Manter</b> no que não deve mudar. Base: ativos financeiros de ${fmtMoney(fin)} (imóveis ficam de fora).</p></div><button class="btn sm" data-act="tg-reset">Voltar à carteira atual</button></div>
  <div class="tscroll ctable" style="margin-top:10px"><table class="tbl rebal"><thead><tr><th>Grupo</th><th>Manter</th><th>Sugestão</th><th class="num">Atual</th><th class="num">Alvo</th><th>Alvo · arraste para ajustar</th><th class="num">Diferença</th><th class="num">Ajuste</th></tr></thead><tbody id="rebTbl">${rows}</tbody></table></div>
  <div class="tglegend"><span><i class="cur"></i>Atual</span><span><i class="tg"></i>Alvo (arraste)</span><span id="tgSum">Soma dos alvos: 100,0%</span><span>Mexer em um grupo compensa nos grupos sem Manter, na proporção. Grupo com Manter não muda.</span></div>
  <p class="fine">Simulação ilustrativa. Não é recomendação de investimento: siga o perfil de suitability do cliente e a política da casa.</p>`;
  return part==='rebal'?rebHTML:cardsHTML;;
}
function gauge(v,lbl){const vv=Math.max(0,Math.min(100,v)),t=Math.PI*vv/100,R=70,cx=90,cy=86,x=cx-R*Math.cos(t),y=cy-R*Math.sin(t),col=vv<40?'#cf8a95':vv<70?'#d6b866':'#6fb592',id='gg'+(++chN);
  return `<svg viewBox="0 0 180 112" width="230" height="143" role="img" aria-label="${esc(lbl)}: ${Math.round(vv)} de 100"><defs><linearGradient id="${id}" x1="0" x2="1"><stop offset="0" stop-color="${shade(col,1.2)}"/><stop offset="1" stop-color="${shade(col,.72)}"/></linearGradient><filter id="${id}f" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="3" flood-color="#000" flood-opacity=".28"/></filter></defs>
  <path d="M${cx-R} ${cy} A${R} ${R} 0 0 1 ${cx+R} ${cy}" fill="none" stroke="var(--track)" stroke-width="18" stroke-linecap="round"/>
  ${vv>0.5?`<path d="M${cx-R} ${cy} A${R} ${R} 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}" fill="none" stroke="url(#${id})" stroke-width="18" stroke-linecap="round" filter="url(#${id}f)"/>`:''}
  <text x="${cx}" y="${cy-10}" text-anchor="middle" font-size="32" font-weight="800" fill="currentColor">${Math.round(vv)}</text><text x="${cx}" y="${cy+10}" text-anchor="middle" font-size="10" font-weight="700" fill="var(--muted)">de 100</text></svg>`;}
const pp=v=>(isFinite(v)?v:0).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+'%';
function tgtVals(){const C=W.conf;if(!C.tgt||!C.tgt.keep){const {fin,cur}=rebalBase();const v=cur.map(x=>x/fin*100);C.tgt={v,keep:v.map(()=>false)};}return C.tgt.v;}
function tgtKeep(){tgtVals();return W.conf.tgt.keep;}
function rebalBase(){const finA=W.conf.assets.filter(a=>!['Imóveis','Participações'].includes(a.classe)),fin=sumA(finA)||1;return {fin,cur:GROUPS.map(g=>sumA(finA.filter(a=>(GROUP_OF[a.classe]||'Outros')===g)))};}
function rebalActive(cur){const T=tgtVals();return GROUPS.map((g,i)=>i).filter(i=>!(GROUPS[i]==='Outros'&&!cur[i]&&!T[i]));}
function rebalCells(i,cur,fin){const T=tgtVals(),c=cur[i]/fin*100,t=T[i],adj=t/100*fin-cur[i],d=t-c;return {c,t,diff:(d>0?'+':'')+d.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+' p.p.',cls:Math.abs(adj)<1?'':adj>0?'up-t':'down-t',adj:Math.abs(adj)<1?'Manter':(adj>0?'Aumentar ':'Reduzir ')+fmtMoney(Math.abs(adj))};}
function rebalRows(){const {fin,cur}=rebalBase(),K=tgtKeep();return rebalActive(cur).map(i=>{const r=rebalCells(i,cur,fin),g=GROUPS[i],kp=!!K[i];return `<tr data-g="${i}" class="${kp?'keep':''}"><td><b>${g}</b></td><td class="kpc"><label class="keepck"><input type="checkbox" data-keep="${i}" ${kp?'checked':''} aria-label="Manter ${g} sem alteração"></label></td><td class="sugcell"><button type="button" class="suggbtn" data-act="sg-open" data-sugg="${i}" title="Sugestões de ativos para ${g}" aria-label="Sugestões de ativos para ${g}"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6"></path><path d="M10 22h4"></path><path d="M12 2a7 7 0 0 0-4 12.8c.5.4.9 1 1 1.7v.5h6v-.5c.1-.7.5-1.3 1-1.7A7 7 0 0 0 12 2z"></path></svg></button></td><td class="num">${pp(r.c)}</td><td class="num tgv"><b>${pp(r.t)}</b></td><td class="tgcell"><input type="range" class="tgr" min="0" max="100" step="0.5" value="${r.t}" data-tg="${i}" style="--cur:${Math.min(100,r.c)}%" ${kp?'disabled title="Grupo mantido: desmarque Manter para ajustar"':''} aria-label="Alvo de ${g}, em percentual"></td><td class="num tgd">${r.diff}</td><td class="num tga ${r.cls}">${r.adj}</td></tr>`;}).join('');}
function updateRebal(){const {fin,cur}=rebalBase(),T=tgtVals();document.querySelectorAll('#rebTbl tr[data-g]').forEach(tr=>{const i=+tr.dataset.g,r=rebalCells(i,cur,fin);tr.querySelector('.tgv').innerHTML=`<b>${pp(r.t)}</b>`;const rg=tr.querySelector('.tgr');if(rg&&document.activeElement!==rg)rg.value=r.t;tr.querySelector('.tgd').textContent=r.diff;const a=tr.querySelector('.tga');a.textContent=r.adj;a.className='num tga '+r.cls;});const sm=document.getElementById('tgSum');if(sm)sm.textContent='Soma dos alvos: '+pp(T.reduce((x,y)=>x+y,0));}
function setTarget(i,v){
  const T=tgtVals(),K=tgtKeep(),{cur}=rebalBase(),act=rebalActive(cur);if(K[i])return T[i];v=Math.max(0,Math.min(100,v));
  const oth=act.filter(j=>j!==i&&!K[j]);if(!oth.length)return T[i];
  const S=oth.reduce((s,j)=>s+T[j],0);let d=v-T[i];if(d>S)d=S;if(Math.abs(d)<1e-9)return T[i];
  if(d>0)oth.forEach(j=>{T[j]-=S>0?d*T[j]/S:0;});else{oth.forEach(j=>{T[j]+=S>0?-d*T[j]/S:-d/oth.length;});}
  T[i]+=d;[i,...oth].forEach(j=>{T[j]=Math.max(0,Math.round(T[j]*10)/10);});
  const fix=100-T.reduce((x,y)=>x+y,0);if(Math.abs(fix)>1e-9){const j2=oth.slice().sort((a,b)=>T[b]-T[a])[0];T[j2]=Math.max(0,T[j2]+fix);}
  return T[i];
}
{const _rc=rebalCells;rebalCells=function(i,cur,fin){const r=_rc(i,cur,fin);if(W.conf&&W.conf.tgt&&W.conf.tgt.keep&&W.conf.tgt.keep[i]){r.adj='Manter';r.cls='';r.diff='0,0 p.p.';}return r;};}
function fitDeck(){const vp=document.getElementById('deckVp'),sc=document.getElementById('deckScale');if(!vp||!sc)return;const k=vp.clientWidth/1280;sc.style.transform=`scale(${k})`;vp.style.height=(720*k)+'px';}
function deckGo(i){const C=W.conf,tr=document.getElementById('deckTrack');if(!tr)return;const sl=tr.querySelectorAll(':scope>.sl'),N=sl.length;i=Math.max(0,Math.min(N-1,i));C.slide=i;tr.style.transform=`translateX(${-i*1280}px)`;sl.forEach((x,j)=>x.setAttribute('aria-hidden',j===i?'false':'true'));const n=document.getElementById('dkN');if(n)n.textContent=`${i+1} / ${N}`;document.querySelectorAll('.dk-dot').forEach((d,j)=>{d.classList.toggle('on',j===i);d.setAttribute('aria-current',j===i?'true':'false');});}
function ring(v,size,sw,col){const r=(size-sw)/2,c=2*Math.PI*r,id='rg'+(++chN),vv=Math.max(0,Math.min(100,v));return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade(col,1.18)}"/><stop offset="1" stop-color="${shade(col,.82)}"/></linearGradient><filter id="${id}f" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#000" flood-opacity=".2"/></filter></defs><circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="#ecebe7" stroke-width="${sw}"/><circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="url(#${id})" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${(c*vv/100).toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 ${size/2} ${size/2})" filter="url(#${id}f)"/></svg>`;}
function radar(dims){const S=460,cx=230,cy=215,R=118,n=dims.length,pt=(i,f)=>{const a=-Math.PI/2+i*2*Math.PI/n;return [cx+R*f*Math.cos(a),cy+R*f*Math.sin(a)];};
  const poly=f=>dims.map((_,i)=>pt(i,f).map(z=>z.toFixed(1)).join(',')).join(' ');
  let s=`<svg viewBox="0 0 ${S} ${S}" width="100%" style="max-width:420px;display:block;margin:auto;overflow:visible" role="img" aria-label="Radar das seis dimensões"><defs><linearGradient id="rdg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2c200" stop-opacity=".55"/><stop offset="1" stop-color="#d4a017" stop-opacity=".3"/></linearGradient></defs>`;
  [.25,.5,.75,1].forEach(f=>{s+=`<polygon points="${poly(f)}" fill="${f===1?'#fff':'none'}" stroke="#e2dccd" stroke-width="1"/>`;});
  dims.forEach((_,i)=>{const [x,y]=pt(i,1);s+=`<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#e2dccd"/>`;});
  s+=`<polygon points="${dims.map((d,i)=>pt(i,Math.max(.03,d[1]/100)).map(z=>z.toFixed(1)).join(',')).join(' ')}" fill="url(#rdg)" stroke="#c99a00" stroke-width="2.5" stroke-linejoin="round" style="filter:drop-shadow(0 3px 4px rgba(0,0,0,.18))"/>`;
  dims.forEach((d,i)=>{const [x,y]=pt(i,Math.max(.03,d[1]/100));s+=`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="#3a3d45" stroke="#fff" stroke-width="2"><title>${esc(d[0])}: ${Math.round(d[1])}</title></circle>`;const [lx,ly]=pt(i,1.2);s+=`<text x="${lx.toFixed(1)}" y="${(ly+4).toFixed(1)}" text-anchor="${Math.abs(lx-cx)<8?'middle':lx>cx?'start':'end'}" font-size="12" font-weight="800" fill="#4f535c">${esc(d[3])}</text>`;});
  return s+'</svg>';}
function stratHTML0(){
  const C=W.conf;
  if(C.hideStrat)return `<div class="panel"><p class="fine" style="margin:0">Relatório estratégico excluído desta tela. <button class="linkbtn" data-act="strat-show">Mostrar de novo</button></p></div>`;
  const A=C.assets,tot=sumA(A),ft=tot||1,val=a=>+a.total||0,P=pp;
  const by=f=>{const m={};A.forEach(a=>{const k=f(a);m[k]=(m[k]||0)+val(a);});return Object.entries(m).sort((x,y)=>y[1]-x[1]);};
  const N1=v=>v.toLocaleString('pt-BR',{maximumFractionDigits:1});
  const soft=(hex,k)=>{const n=parseInt(hex.slice(1),16);return '#'+[n>>16&255,n>>8&255,n&255].map(v=>Math.round(v+(255-v)*k).toString(16).padStart(2,'0')).join('');};
  const XP={y:'#f2c200',y2:'#f7d96a',g1:'#3a3d45',g2:'#5c6068',g3:'#9a9ea8',g4:'#d9dbe0'};
  const GREENS=['#2e6e50','#4c9a72','#7dbf98','#b0d9c1','#d4a017','#8a8f99','#c3c6cd','#5c6068'];
  const BLUES=['#2c4a7e','#3f66a8','#6b8fcf','#9db6e3','#c9a227','#5c6068','#8a8f99','#b9bdc6'];
  const cls=by(a=>a.classe),ins=by(a=>a.inst),curs=by(curOf),ccol={},bcol={};cls.forEach(([c],i)=>{ccol[c]=GREENS[i%GREENS.length];bcol[c]=BLUES[i%BLUES.length];});
  const neff=L=>{const q=L.reduce((t,[,v])=>t+Math.pow(v/ft,2),0);return q?1/q:0;};
  const nEff=(()=>{const q=A.reduce((t,a)=>t+Math.pow(val(a)/ft,2),0);return q?1/q:0;})();
  const bank=A.filter(a=>/^(CDB|LCI|LCA|LCD|RDB|LIG)\b/i.test(a.nome||'')),bankBy={};bank.forEach(a=>{bankBy[a.inst]=(bankBy[a.inst]||0)+val(a);});
  const bankTot=Object.values(bankBy).reduce((x,v)=>x+v,0),fgcCov=Object.values(bankBy).reduce((x,v)=>x+Math.min(v,250000),0),fgcExc=bankTot-fgcCov;
  const intl=A.filter(a=>GROUP_OF[a.classe]==='Internacional').reduce((x,a)=>x+val(a),0)/ft*100;
  const caixa=A.filter(a=>a.classe==='Caixa').reduce((x,a)=>x+val(a),0);
  const sorted=A.slice().sort((x,y)=>val(y)-val(x)),maxA=sorted[0],topI=ins[0],topC=cls[0];
  const sc=[
    ['Diversificação entre classes',Math.min(100,neff(cls)/5*100),`${N1(neff(cls))} classes efetivas`,'Classes'],
    ['Diversificação institucional',Math.min(100,neff(ins)/5*100),`${N1(neff(ins))} instituições efetivas`,'Instituições'],
    ['Concentração por ativo',maxA?Math.max(0,Math.min(100,100-(val(maxA)/ft-0.05)*500)):100,maxA?`Maior posição: ${P(val(maxA)/ft*100)}`:'—','Por ativo'],
    ['Cobertura do FGC',bankTot?fgcCov/bankTot*100:100,bankTot?`${P(fgcCov/bankTot*100)} coberto`:'Sem títulos bancários','FGC'],
    ['Liquidez imediata',Math.min(100,caixa/ft*100/3*100),`${P(caixa/ft*100)} em liquidez diária`,'Liquidez'],
    ['Alocação internacional',intl<10?intl/10*100:intl>30?Math.max(0,100-(intl-30)*4):100,`${P(intl)} no exterior`,'Internacional']];
  const score=A.length?sc.reduce((x,r)=>x+r[1],0)/sc.length:0,slabel=score>=70?'Robusta':score>=40?'Adequada, com ressalvas':'Requer atenção';
  const scol=v=>v<40?'#c0614f':v<70?'#d4a017':'#4c9a72';
  const tg=tgtVals(),{fin,cur:gcur}=rebalBase();
  const gaps=GROUPS.map((g,i)=>({g,gap:tg[i]/100*fin-gcur[i],cur:gcur[i]/fin*100,tg:tg[i]})).filter(x=>x.cur>0||x.tg>0);
  const mat={};A.forEach(a=>{if(!['Renda fixa','Offshore','COE'].includes(a.classe))return;const m=(a.nome||'').match(/\b(20\d{2})\b/);if(m)mat[m[1]]=(mat[m[1]]||0)+val(a);});
  const yrs=Object.keys(mat).sort(),mt=yrs.reduce((x,y)=>x+mat[y],0)||1,peak=yrs.slice().sort((x,y)=>mat[y]-mat[x])[0];
  const rec=[];
  if(topI&&topI[1]/ft>0.3)rec.push({p:'alta',s:'concentração institucional',t:'Concentração institucional',v:topI[1]-0.3*ft,d:`${INST[topI[0]].n} responde por ${P(topI[1]/ft*100)} do patrimônio. Recomenda-se reduzir para até 30%, redistribuindo cerca de ${fmtShort(topI[1]-0.3*ft)}.`});
  if(fgcExc>0)rec.push({p:'alta',s:'excedente à garantia do FGC',t:'Proteção do FGC',v:fgcExc,d:`${fmtShort(fgcExc)} em CDB, LCI e LCA superam o limite de cobertura. Sugere-se pulverizar entre emissores ou migrar para títulos públicos.`});
  if(maxA&&val(maxA)/ft>0.1)rec.push({p:'media',s:'concentração em um único ativo',t:'Concentração por ativo',v:val(maxA)-0.1*ft,d:`${maxA.nome||maxA.cod} representa ${P(val(maxA)/ft*100)} do patrimônio. Recomenda-se limitar posições individuais a 10%.`});
  const liq=0.03*ft-caixa;if(A.length&&liq>1)rec.push({p:'media',s:'reserva de liquidez',t:'Reserva de liquidez',v:liq,d:`Manter ao menos 3% em liquidez diária: reserva adicional de ${fmtShort(liq)}.`});
  if(peak&&mat[peak]/mt>0.3)rec.push({p:'info',s:`vencimentos concentrados em ${peak}`,t:'Escalonamento de vencimentos',v:mat[peak],d:`${P(mat[peak]/mt*100)} da renda fixa vence em ${peak}. Distribuir ao longo de dois ou três anos reduz o risco de reinvestimento.`});
  const up=gaps.slice().sort((x,y)=>y.gap-x.gap)[0],dn=gaps.slice().sort((x,y)=>x.gap-y.gap)[0];
  if(up&&up.gap>1)rec.push({p:'info',s:`aderência à alocação-alvo`,t:`Elevar ${up.g.toLowerCase()}`,v:up.gap,d:`De ${P(up.cur)} para ${P(up.tg)} dos ativos financeiros, conforme a alocação-alvo.`});
  if(dn&&dn.gap<-1)rec.push({p:'info',s:`aderência à alocação-alvo`,t:`Reduzir ${dn.g.toLowerCase()}`,v:-dn.gap,d:`De ${P(dn.cur)} para ${P(dn.tg)} dos ativos financeiros, conforme a alocação-alvo.`});
  const pr={alta:0,media:1,info:2};rec.sort((a,b)=>pr[a.p]-pr[b.p]||(b.v||0)-(a.v||0));
  const showCur=curs.some(([k])=>!['BRL','USD'].includes(k));
  const dbox=(title,segs,center,sub)=>`<div class="s-card"><h4>${title}</h4><div class="pcbox"><div class="d3wrap">${donut3d(segs,title)}<div class="d3c"><b>${center}</b><small>${sub}</small></div></div><div class="pleg">${segs.map(x=>`<div class="plrow"><i style="background:${x[2]}"></i><span class="plname">${x[3]?instIconHtml(x[3]):''}<span>${esc(x[0])}</span></span><em>${fmtMoney(x[1])}</em><b>${P(x[1]/ft*100)}</b></div>`).join('')}</div></div></div>`;
  const segC=cls.map(([c,v])=>[c,v,ccol[c]]),segI=ins.map(([k,v])=>[INST[k].n,v,soft(INST[k].c,.25),k]),segM=curs.map(([k,v])=>[CUR_LBL[k]||k,v,k==='BRL'?XP.g1:k==='USD'?XP.y:soft(CUR_COL[k]||'#9aa0ad',.2)]);
  const rgbOf=(hex,f)=>{const n=parseInt(hex.slice(1),16);return [n>>16&255,n>>8&255,n&255].map(v=>Math.max(0,Math.min(255,Math.round(v*f))));};
  const tm=cls.map(([c,v])=>{const L=A.filter(a=>a.classe===c).sort((x,y)=>val(y)-val(x)),base=bcol[c];
    return `<div class="tmc" style="flex:${v} 1 0"><div class="tmh" title="${esc(c)}">${esc(c)} · ${P(v/ft*100)}</div>${L.map((a,i)=>{const f=Math.max(.7,1-i*.06),rgb=rgbOf(base,f),lum=(rgb[0]*.299+rgb[1]*.587+rgb[2]*.114)/255,big=val(a)/ft>0.018;
      return `<div class="tma" style="flex:${val(a)||0.0001} 1 0;background:linear-gradient(160deg,rgb(${rgbOf(base,Math.min(1.12,f+.12)).join(',')}),rgb(${rgb.join(',')}));color:${lum>.62?'#2b2e35':'#fff'}" title="${esc(a.nome)} · ${fmtMoney(val(a))} · ${P(val(a)/ft*100)}">${big?`<b>${esc(a.nome||a.cod)}</b><span>${fmtShort(val(a))} · ${P(val(a)/ft*100)}</span>`:''}</div>`;}).join('')}</div>`;}).join('');
  const clsK=cls.map(x=>x[0]),insK=ins.map(x=>x[0]),cell=(k,c)=>A.filter(a=>a.inst===k&&a.classe===c).reduce((x,a)=>x+val(a),0);
  const maxCell=Math.max(1,...insK.flatMap(k=>clsK.map(c=>cell(k,c))));
  const heat=`<div class="heatwrap"><table class="heat"><thead><tr><th>Instituição</th>${clsK.map(c=>`<th>${esc(c)}</th>`).join('')}<th>Total</th></tr></thead><tbody>${ins.map(([k,tv])=>`<tr><td class="hn"><span>${instIconHtml(k)}${INST[k].n.split(' /')[0]}</span></td>${clsK.map(c=>{const v=cell(k,c),t=v/maxCell,mx=(a,b)=>'rgb('+a.map((x,ii)=>Math.round(x+(b[ii]-x)*t)).join(',')+')';return `<td style="background:${v?mx([234,238,250],[96,114,184]):'#f5f6fa'};color:${t>.5?'#fff':'#2b2e35'}" title="${esc(INST[k].n)} · ${esc(c)}: ${fmtMoney(v)}">${v?P(v/ft*100):'·'}</td>`;}).join('')}<td style="background:#e9e4f5;color:#3d3566">${P(tv/ft*100)}</td></tr>`).join('')}</tbody></table></div>`;
  const fgcI=Object.keys(bankBy).sort((x,y)=>bankBy[y]-bankBy[x]);
  const cFgc=fgcI.length?barChart({label:'Cobertura do FGC por instituição',cats:fgcI.map(k=>INST[k].n.split(' /')[0]),stacked:true,series:[{n:'Dentro da cobertura',c:XP.g2,v:fgcI.map(k=>Math.min(bankBy[k],250000))},{n:'Acima do limite',c:XP.y,v:fgcI.map(k=>Math.max(0,bankBy[k]-250000))}]}):'<div class="empty">Não há CDB, LCI ou LCA na carteira.</div>';
  const cCI=barChart({label:'Classes por instituição',cats:insK.map(k=>INST[k].n.split(' /')[0]),stacked:true,series:clsK.map(c=>({n:c,c:bcol[c],v:insK.map(k=>cell(k,c))}))});
  const cProf=barChart({label:'Carteira atual e carteira de referência',cats:gaps.map(x=>x.g),series:[{n:'Carteira atual',c:XP.g1,v:gaps.map(x=>x.cur)},{n:'Alocação-alvo',c:XP.y,grad:['#c08f00','#f2c200','#f9e08a'],v:gaps.map(x=>x.tg)}],yfmt:v=>Math.round(v)+'%',tfmt:v=>P(v)});
  let acc=0;const cMat=yrs.length?barChart({label:'Perfil de vencimentos',cats:yrs,series:[{n:'Valor a vencer',c:'#2f8fa8',grad:['#1f6e8c','#2f8fa8','#6cc0cf'],v:yrs.map(y=>mat[y])}],line:{n:'Acumulado (%)',c:XP.y,v:yrs.map(y=>(acc+=mat[y])/mt*100)}}):'<div class="empty">Não foram identificados vencimentos.</div>';
  let ac2=0;const top8=sorted.slice(0,8),cPar=barChart({label:'Concentração das maiores posições',cats:top8.map(a=>a.nome||a.cod),series:[{n:'Valor da posição',c:XP.g1,grad:['#24262b','#3f424a','#7d818a'],v:top8.map(val)}],line:{n:'Participação acumulada (%)',c:XP.y,v:top8.map(a=>(ac2+=val(a))/ft*100)}});
  const wc=A.filter(a=>a.vlCo!==''&&a.vlCo!=null&&a.qtd!==''&&a.qtd!=null),cl4=[...new Set(wc.map(a=>a.classe))];
  const cost=cl4.map(c=>wc.filter(a=>a.classe===c).reduce((x,a)=>x+a.qtd*a.vlCo,0)),now4=cl4.map(c=>sumA(wc.filter(a=>a.classe===c)));
  const cCost=cl4.length?barChart({label:'Custo de aquisição e valor da posição',cats:cl4,series:[{n:'Custo de aquisição',c:'#a9adb6',grad:['#9ea2ab','#b3b7bf','#8d919a'],v:cost},{n:'Valor da posição',c:XP.g1,grad:['#24262b','#3f424a','#7d818a'],v:now4}]}):'<div class="empty">Não há posições com custo de aquisição informado.</div>';
  const gains=cl4.map((c,i)=>{const g=cost[i]?(now4[i]/cost[i]-1)*100:0;return `<div class="gain"><small>${esc(c)}</small><b class="${g>=0?'up-t':'down-t'}">${g>=0?'+':''}${g.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})}%</b></div>`;}).join('');
  const dd=v=>v?String(v).split('-').reverse().join('/'):'—',mv=v=>v===''||v==null?'—':fmtMoney(v);
  const cli=esc(W.cli.nome||'Marina Duarte'),db=W.date.split('-').reverse().join('/'),today=new Date().toLocaleDateString('pt-BR'),opn=esc((W.cli.op||'').replace(' (B2B)',''));
  const B0=C.base||[],btot=sumA(B0),nNew=A.filter(a=>!a.file).length,nDel=B0.filter(b=>!A.some(a=>a.id===b.id)).length,dv=tot-btot;
  const bC={};B0.forEach(a=>{bC[a.classe]=(bC[a.classe]||0)+(+a.total||0);});
  const varC=[...new Set([...Object.keys(bC),...cls.map(x=>x[0])])].map(k=>{const cv=(cls.find(x=>x[0]===k)||[0,0])[1],d=cv/ft*100-(btot?(bC[k]||0)/btot*100:0);return Math.abs(d)<0.05?'':`<span class="${d>0?'up-t':'down-t'}">${esc(k)} ${d>0?'+':''}${d.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})} p.p.</span>`;}).filter(Boolean).join('');
  const lowN=A.reduce((x,a)=>x+Object.keys(a.low||{}).length,0),nA=A.length||1,qcol=v=>v<40?'#c0614f':v<70?'#d4a017':'#4c9a72';
  const dq=[['CNPJ preenchido',A.filter(a=>a.cnpj).length],['ISIN ou CTIP',A.filter(a=>a.isin||a.ctip).length],['Data da compra',A.filter(a=>a.dtCo).length],['Valor da compra',A.filter(a=>a.vlCo!==''&&a.vlCo!=null).length],['Leitura conferida',A.filter(a=>!Object.keys(a.low||{}).length).length]];
  const internal=`<details class="panel s-int"><summary>Controle interno · não faz parte do relatório do cliente</summary>
    <div class="tbar"><span class="muted">Extração original: ${B0.length} ativos · ${fmtMoney(btot)}</span><span>Atual: ${A.length} ativos · ${fmtMoney(tot)} <span class="${dv>0?'up-t':dv<0?'down-t':''}">(${dv<0?'−':'+'}${fmtMoney(Math.abs(dv))})</span></span><span class="muted">${nNew} incluído(s) · ${nDel} excluído(s)</span><span class="ok-t">✓ Mesmos valores e total da tabela “incluir e excluir linhas”</span></div>
    <p class="sub" style="margin-top:12px">Variação por classe desde a extração</p><div class="s-chips">${varC||'<span>Sem variação</span>'}</div>
    <p class="sub" style="margin-top:12px">Qualidade dos dados${lowN?` · ${lowN} campo(s) de baixa confiança pendente(s)`:''}</p><div class="dq" style="margin-top:6px">${dq.map(([n,v])=>`<span>${n}</span><div class="bar"><i style="width:${v/nA*100}%;background:${qcol(v/nA*100)}"></i></div><b>${v} de ${A.length}</b>`).join('')}</div></details>`;
  // slides
  const S=[];
  S.push({cover:true,body:`<div class="cv-t"><h2>Relatório Estratégico<br>de Patrimônio</h2><div class="rule"></div><p>Preparado para ${cli}</p><small>Data-base ${db} · Emissão ${today} · Consultor Gabriel Bordes · ${opn}</small></div>
    <div class="cv-n"><div><b>${fmtShort(tot)}</b><span>Patrimônio consolidado</span></div><div><b>${A.length}</b><span>Posições</span></div><div><b>${ins.length}</b><span>Instituições</span></div><div><b>${Math.round(score)}</b><span>Índice de robustez</span></div></div>`});
  const bn=(l,v,sub,bar,col)=>`<div class="bn"><small>${l}</small><b>${v}</b><div>${bar!=null?`<div class="bar"><i style="width:${Math.max(2,Math.min(100,bar))}%;background:${col||XP.y}"></i></div>`:''}<span>${sub}</span></div></div>`;
  S.push({t:'Visão geral',body:`<div class="sl-b bn-g">${bn('Patrimônio consolidado',fmtShort(tot),fmtMoney(tot)||'R$ 0,00')}${bn('Posições',A.length,`${cls.length} classes de ativos`)}${bn('Instituições',ins.length,topI?`maior: ${INST[topI[0]].n.split(' /')[0]}`:'—')}${bn('Maior exposição',topI?P(topI[1]/ft*100):'—','referência: até 30%',topI?topI[1]/ft*100:0,topI&&topI[1]/ft>0.3?XP.y:XP.g2)}${bn('Excedente ao FGC',fmtShort(fgcExc),'CDB, LCI e LCA')}${bn('Internacional',P(intl),'faixa: 10% a 30%',intl,XP.g2)}${bn('Liquidez imediata',P(caixa/ft*100),'referência: 3%',caixa/ft*100/3*100,XP.g2)}${bn('Diversificação',N1(nEff),'posições de igual peso')}</div>`});
  S.push({t:'Índice de Robustez Patrimonial',body:`<div class="sl-b rb-g"><div class="rb-ring">${ring(score,260,26,scol(score))}<div class="c"><b>${Math.round(score)}</b><small>de 100</small></div><h4>${slabel}</h4></div><div>${radar(sc)}</div><div class="rb-dims">${sc.map(([n,v,d])=>`<div class="rb-d"><div class="mr">${ring(v,58,7,scol(v))}<b>${Math.round(v)}</b></div><div><strong>${n}</strong><span>${d}</span></div></div>`).join('')}</div></div>`});
  S.push({t:'Composição patrimonial',body:`<div class="sl-b" style="grid-template-columns:repeat(${showCur?3:2},minmax(0,1fr))">${dbox('Por classe de ativo',segC,fmtShort(tot),`${cls.length} classes`)}${dbox('Por instituição',segI,String(ins.length),'instituições')}${showCur?dbox('Por moeda',segM,P(100-(curs.find(x=>x[0]==='BRL')||[0,0])[1]/ft*100),'fora do real'):''}</div>`});
  S.push({t:'Mapa patrimonial',body:`<div class="sl-b"><div class="tm">${tm||'<div class="empty">Sem posições.</div>'}</div></div>`});
  S.push({t:'Risco de contraparte e garantias',body:`<div class="sl-b" style="grid-template-columns:1.1fr 1fr"><div class="s-card"><h4>Instituição × classe de ativo</h4>${heat}</div><div class="s-card"><h4>Cobertura do FGC por instituição</h4>${cFgc}</div></div>`});
  S.push({t:'Classes de ativo por instituição',body:`<div class="sl-b"><div class="s-card">${cCI}</div></div>`});
  S.push({t:'Aderência à carteira de referência',body:`<div class="sl-b" style="grid-template-columns:2fr 1fr"><div class="s-card"><h4>Carteira atual × alocação-alvo</h4>${cProf}</div><div class="adj-list">${gaps.filter(x=>Math.abs(x.gap)>1).sort((a,b)=>Math.abs(b.gap)-Math.abs(a.gap)).slice(0,6).map(x=>`<div class="adj-i ${x.gap>0?'up':'dn'}"><small>${x.g}</small><b>${x.gap>0?'+':'−'}${fmtShort(Math.abs(x.gap))}</b></div>`).join('')||'<div class="adj-i up"><small>Carteira</small><b>Aderente</b></div>'}</div></div>`});
  S.push({t:'Vencimentos e concentração',body:`<div class="sl-b" style="grid-template-columns:1fr 1fr"><div class="s-card"><h4>Perfil de vencimentos</h4>${cMat}</div><div class="s-card"><h4>As oito maiores posições</h4>${cPar}</div></div>`});
  S.push({t:'Custo de aquisição × valor da posição',body:`<div class="sl-b" style="grid-template-columns:2fr 1fr"><div class="s-card">${cCost}</div><div class="gain-g">${gains}</div></div>`});
  const PG=11;for(let k=0;k<Math.max(1,Math.ceil(sorted.length/PG));k++){const part=sorted.slice(k*PG,(k+1)*PG),last=(k+1)*PG>=sorted.length;
    S.push({t:`Posição consolidada${sorted.length>PG?` <small style="font-family:Manrope,sans-serif;font-size:14px;color:#8a8e98">${k+1}/${Math.ceil(sorted.length/PG)}</small>`:''}`,body:`<div class="sl-b" style="align-content:start"><table class="ptbl"><thead><tr><th>Instituição</th><th>Ativo</th><th>Classe</th><th>CNPJ</th><th>Aquisição</th><th class="num">Quantidade</th><th class="num">Preço</th><th class="num">Valor da posição</th><th class="num">%</th></tr></thead><tbody>${part.map(a=>`<tr><td><span class="pinst">${instIconHtml(a.inst)}<span>${esc(INST[a.inst].n.split(' /')[0])}</span></span></td><td><b class="an">${esc(a.nome||'—')}</b></td><td>${esc(a.classe)}</td><td><small>${a.cnpj?esc(a.cnpj):'—'}</small></td><td><small>${dd(a.dtCo)} · ${mv(a.vlCo)}</small></td><td class="num">${fmtN(a.qtd)}</td><td class="num">${mv(a.preco)}</td><td class="num"><b>${fmtMoney(val(a))}</b></td><td class="num">${P(val(a)/ft*100)}</td></tr>`).join('')}</tbody>${last?`<tfoot><tr><td colspan="7">Total consolidado · ${A.length} posições</td><td class="num">${fmtMoney(tot)||'R$ 0,00'}</td><td class="num">100,0%</td></tr></tfoot>`:''}</table></div>`});}
  S.push({t:'Considerações estratégicas',body:`<div class="sl-b"><div class="recs">${rec.slice(0,8).map((r,i)=>`<div class="rec ${r.p}"><span class="n">${i+1}</span><div><b>${esc(r.t)}</b><p>${r.d}</p></div><div class="v">${r.v!=null?fmtShort(r.v):'—'}</div></div>`).join('')||'<div class="rec info"><span class="n">✓</span><div><b>Sem pontos de atenção relevantes</b><p>A carteira está enquadrada nos critérios avaliados.</p></div><div class="v">—</div></div>'}</div></div>`});
  const exec=A.length?`<p>O patrimônio consolidado de <b>${fmtMoney(tot)}</b> está distribuído em ${ins.length} instituições financeiras e ${cls.length} classes de ativos, com diversificação equivalente a ${N1(nEff)} posições de igual peso.</p><p>${esc(topC[0])} é a classe predominante, com ${P(topC[1]/ft*100)} do patrimônio, e ${INST[topI[0]].n} concentra a maior parcela institucional, com ${P(topI[1]/ft*100)}. A alocação internacional corresponde a ${P(intl)} e a liquidez imediata a ${P(caixa/ft*100)}.</p><p>O Índice de Robustez Patrimonial é de <b>${Math.round(score)} pontos</b>, classificado como “${slabel}”. ${rec.length?`Os principais pontos de atenção são: ${rec.slice(0,3).map(r=>r.s).join('; ')}.`:'Não foram identificados pontos de atenção relevantes.'}</p>`:'<p>Não há posições registradas.</p>';
  S.push({t:'Sumário executivo',body:`<div class="sl-b ex-g"><div>${exec}</div><div class="s-card"><h4>Destaques</h4><div class="adj-list">${[['Patrimônio',fmtShort(tot)],['Maior exposição',topI?`${INST[topI[0]].n.split(' /')[0]} · ${P(topI[1]/ft*100)}`:'—'],['Excedente ao FGC',fmtShort(fgcExc)],['Índice de robustez',`${Math.round(score)}/100`]].map(([a,b])=>`<div class="adj-i up" style="border-left-color:#b8975a"><small>${a}</small><b style="font-size:19px">${b}</b></div>`).join('')}</div></div></div>`});
  S.push({t:'Notas metodológicas e informações importantes',body:`<div class="sl-b nt" style="align-content:start"><div><p>Posições consolidadas na data-base a partir de extratos das instituições custodiantes e de dados compartilhados via Open Investments. Ativos em moeda estrangeira convertidos pela taxa de câmbio da data-base. Bens não financeiros considerados pelo valor declarado.</p><p>A garantia do Fundo Garantidor de Créditos cobre até R$ 250 mil por CPF e por instituição, com teto de R$ 1 milhão a cada quatro anos. Títulos públicos federais não dependem dessa garantia.</p><p>Os critérios de referência (até 30% por instituição, até 10% por posição, 3% em liquidez diária, 10% a 30% no exterior) e as carteiras de referência por perfil são parâmetros de boas práticas adotados nesta análise e devem ser confirmados conforme a política de investimentos e o perfil de suitability do cliente.</p><p>Este documento tem caráter informativo, não constitui recomendação de investimento, oferta ou solicitação de compra ou venda de ativos, e não apresenta rentabilidade. Documento confidencial, preparado exclusivamente para ${cli}.</p></div></div>`});
  const N=S.length,cur=Math.max(0,Math.min(N-1,C.slide||0));C.slide=cur;
  const slides=S.map((x,i)=>x.cover?`<section class="sl cover" aria-label="Slide ${i+1} de ${N}: capa" aria-hidden="${i===cur?'false':'true'}"><div class="sl-h"><span>Wealth Services</span><span>Confidencial</span></div>${x.body}</section>`
    :`<section class="sl" aria-label="Slide ${i+1} de ${N}" aria-hidden="${i===cur?'false':'true'}"><div class="sl-h"><span>Wealth Services · Relatório Estratégico de Patrimônio</span><span>${i+1} / ${N}</span></div><h3 class="sl-t"><span class="s-num">${String(i).padStart(2,'0')}</span>${x.t}</h3>${x.body}<div class="sl-f"><span>Confidencial · ${cli}</span><span>Data-base ${db}</span></div></section>`).join('');
  return `<div class="s-tool"><span class="s-tag del">EXCLUIR</span><span class="muted">Apresentação para o cliente, atualizada com a tabela “incluir e excluir linhas”</span><button class="btn sm" data-act="strat-del">Excluir seção</button></div>${internal}
  <div class="deck" aria-label="Relatório Estratégico de Patrimônio, apresentação">
    <div class="deck-bar"><button class="dk-btn" data-act="dk-prev" aria-label="Slide anterior">‹</button><span class="dk-n" id="dkN">${cur+1} / ${N}</span><button class="dk-btn" data-act="dk-next" aria-label="Próximo slide">›</button><div class="dk-dots" role="group" aria-label="Ir para o slide">${S.map((x,i)=>`<button class="dk-dot ${i===cur?'on':''}" data-act="dk-go" data-i="${i}" aria-label="Slide ${i+1}" aria-current="${i===cur}"></button>`).join('')}</div></div>
    <div class="deck-vp" id="deckVp" tabindex="0" aria-roledescription="apresentação"><div class="deck-scale" id="deckScale"><div class="deck-track" id="deckTrack" style="transform:translateX(${-cur*1280}px)">${slides}</div></div></div>
  </div>`;
}
function buildReportFile(){
  let track=document.getElementById('deckTrack');let html;
  if(track)html=track.innerHTML;else{const t=document.createElement('div');t.innerHTML=stratHTML();const tr=t.querySelector('#deckTrack');html=tr?tr.innerHTML:'';}
  html=html.replace(/aria-hidden="true"/g,'aria-hidden="false"');
  /* no site o CSS vem de arquivos (não de <style>): copia as regras carregadas */
  const css=[...document.styleSheets].map(x=>{try{return [...x.cssRules].map(r=>r.cssText).join('\n');}catch(_){return '';}}).join('\n');
  const cli=esc(W.cli.nome||'Marina Duarte');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Relatório Estratégico de Patrimônio · ${cli}</title><link href="https://fonts.googleapis.com/css2?family=Manrope:wght@200..800&family=Cormorant+Garamond:wght@500;600;700&display=swap" rel="stylesheet"><style>${css}
:root{padding:0!important;color-scheme:light}
body{margin:0;background:#3a3d45!important;padding:28px;display:flex;flex-direction:column;align-items:center;gap:28px;overflow-x:auto}
body::before{display:none!important}
.sl{box-shadow:0 12px 32px rgba(0,0,0,.4);border:1px solid #b8975a}
@page{size:1280px 720px;margin:0}
@media print{body{background:none!important;padding:0;gap:0;display:block}.sl{box-shadow:none;border:0;break-after:page;page-break-after:always}}
</style></head><body>${html}</body></html>`;
}
const MK={cdi:14.0,
  /* spread sobre o CDI (p.p. a.a.) e volatilidade (% a.a.) por grupo, na ordem de GROUPS */
  sp:{'Renda fixa':1.2,'Fundos e previdência':0.8,'Ações':4.5,'Internacional':-1.0,'Imobiliário':1.5,'Caixa':0,'Outros':0},
  vol:{'Renda fixa':3.0,'Fundos e previdência':4.5,'Ações':22,'Internacional':15,'Imobiliário':13,'Caixa':0.3,'Outros':10},
  /* liquidez diária (D+0/D+1): parcela de cada grupo que vira dinheiro em até 1 dia útil */
  liq:{'Renda fixa':0.2,'Fundos e previdência':0.3,'Ações':0,'Internacional':0,'Imobiliário':0,'Caixa':1,'Outros':0},
  corr:[[1,.55,.20,-.10,.35,.10,.20],[.55,1,.55,.10,.40,.05,.30],[.20,.55,1,.15,.55,0,.30],[-.10,.10,.15,1,.05,-.05,.10],[.35,.40,.55,.05,1,0,.25],[.10,.05,0,-.05,0,1,0],[.20,.30,.30,.10,.25,0,1]],
  asof:'31/08/2026'};
const PROF={
  'Conservador':{vol:3.5,hi:{'Ações':10,'Internacional':10,'Imobiliário':10},lo:{'Caixa':5}},
  'Moderado':{vol:7,hi:{'Ações':25,'Internacional':20,'Imobiliário':15},lo:{'Caixa':3}},
  'Arrojado':{vol:12,hi:{'Ações':45,'Internacional':30,'Imobiliário':20},lo:{'Caixa':2}},
  'Agressivo':{vol:18,hi:{'Ações':70,'Internacional':40,'Imobiliário':25},lo:{'Caixa':1}}};
const COL={'Renda fixa':'#2e5fb8','Fundos e previdência':'#6a4fc2','Ações':'#d0602e','Internacional':'#1b9a86','Imobiliário':'#c49a1c','Caixa':'#7d8aa0','Outros':'#a3a39c'};
const OBJ=[['risk','Manter o risco atual','Maior retorno esperado sem passar da volatilidade de hoje.'],
  ['less','Reduzir o risco em 15%','Maior retorno com 15% menos volatilidade que hoje.'],
  ['ret','Buscar retorno maior','Menor risco para render 1 p.p. a mais por ano que hoje.'],
  ['intl','Aumentar a exposição internacional','Pelo menos 10% (ou +5 p.p.) no exterior, com risco parecido com o de hoje.'],
  ['liq','Manter pelo menos 30% em liquidez','30% resgatáveis em até D+1, sem aumentar o risco.'],
  ['vol','Escolher o nível de risco','Arraste para escolher a volatilidade e veja a melhor carteira para ela.']];
const G=()=>GROUPS,n=()=>GROUPS.length;
const f1=v=>(isFinite(v)?v:0).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1});
const f2=v=>(isFinite(v)&&Math.abs(v)>=0.005?v:0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const pc=v=>f1(v)+'%';
const brl0=v=>'R$ '+Math.round(v).toLocaleString('pt-BR');
const S=()=>{const C=W.conf;if(!C.mk)C.mk={prof:'Moderado',obj:'risk',vt:null,sel:'rec',cdi:MK.cdi,sp:Object.assign({},MK.sp),vol:Object.assign({},MK.vol),mc:20};if(C.mk.mc===undefined)C.mk.mc=20;return C.mk};
function model(){const s=S(),g=G();const mu=g.map(k=>s.cdi+(s.sp[k]||0)),sd=g.map(k=>Math.max(0.05,+s.vol[k]||0)),cv=g.map((a,i)=>g.map((b,j)=>MK.corr[i][j]*sd[i]*sd[j]));return {mu,sd,cv,rf:s.cdi,lq:g.map(k=>MK.liq[k]||0)}}
function st(w,M){let r=0,v=0,l=0;for(let i=0;i<w.length;i++){r+=w[i]*M.mu[i];l+=w[i]*M.lq[i];for(let j=0;j<w.length;j++)v+=w[i]*w[j]*M.cv[i][j]}const vol=Math.sqrt(Math.max(v,0));return {r,v:vol,sh:vol>0?(r-M.rf)/vol:0,l:l*100,worst:r-1.645*vol}}
/* subida por trocas entre pares: mantém a soma em 100% e respeita grupos travados (Manter) */
function climb(w0,score,fixed,lo){let w=w0.slice(),best=score(w);const N=w.length,steps=[.1,.05,.02,.01,.005,.002,.001];
  for(const s of steps){for(let pass=0;pass<120;pass++){let bi=-1,bj=-1,bd=0,bv=best;
    for(let i=0;i<N;i++){if(fixed[i])continue;const d=Math.min(s,w[i]-(lo[i]||0));if(d<=1e-9)continue;for(let j=0;j<N;j++){if(j===i||fixed[j])continue;w[i]-=d;w[j]+=d;const v=score(w);w[i]+=d;w[j]-=d;if(v>bv+1e-12){bv=v;bi=i;bj=j;bd=d}}}
    if(bi<0)break;w[bi]-=bd;w[bj]+=bd;best=bv}}
  return w}
function solve(spec,ctx){const {M,fixed,cur}=ctx,N=n(),g=G();const lo=g.map((k,i)=>fixed[i]?cur[i]:Math.max(0,((spec.lo||{})[k]||0)/100)),hi=g.map((k,i)=>fixed[i]?cur[i]:Math.min(1,((spec.hi||{})[k]??100)/100));
  if(spec.mc!=null)for(let i=0;i<N;i++){if(fixed[i])continue;lo[i]=Math.max(lo[i],cur[i]-spec.mc/100);hi[i]=Math.min(hi[i],cur[i]+spec.mc/100)}
  if(!fixed[g.indexOf('Outros')])hi[g.indexOf('Outros')]=Math.min(hi[g.indexOf('Outros')],cur[g.indexOf('Outros')]);
  const pen=w=>{let p=0;for(let i=0;i<N;i++){if(w[i]>hi[i])p+=w[i]-hi[i];if(w[i]<lo[i])p+=lo[i]-w[i]}const s=st(w,M);if(spec.vmax!=null&&s.v>spec.vmax)p+=(s.v-spec.vmax)/100;if(spec.rmin!=null&&s.r<spec.rmin)p+=(spec.rmin-s.r)/100;if(spec.lmin!=null&&s.l<spec.lmin)p+=(spec.lmin-s.l)/100;return {p,s}};
  const sc=w=>{const {p,s}=pen(w);const o=spec.goal==='minv'?-s.v:spec.goal==='sharpe'?s.sh:s.r;return o-1e4*p};
  const free=fixed.map(f=>!f),fsum=1-cur.reduce((t,x,i)=>t+(fixed[i]?x:0),0),nf=free.filter(Boolean).length||1;
  const eq=cur.map((x,i)=>fixed[i]?x:fsum/nf);let best=null,bv=-Infinity;
  for(const s0 of [cur,eq,spec.seed].filter(Boolean)){const w=climb(s0,sc,fixed,lo.map((x,i)=>Math.min(x,s0[i])));const v=sc(w);if(v>bv){bv=v;best=w}}
  const {p,s}=pen(best);return {w:best,s,ok:p<1e-6}}
function rng(seed){let x=seed>>>0||1;return()=>{x^=x<<13;x>>>=0;x^=x>>17;x^=x<<5;x>>>=0;return x/4294967296}}
function compute(){const C=W.conf,{fin,cur}=rebalBase(),M=model(),N=n(),g=G();const cw=cur.map(x=>x/fin);const K=tgtKeep(),fixed=g.map((k,i)=>!!K[i]);
  const T=tgtVals().map(x=>x/100);const ctx={M,fixed,cur:cw};const s=S(),P=PROF[s.prof];
  const A=st(cw,M),TG=st(T,M);
  const mv=solve({goal:'minv'},ctx),mx=solve({goal:'ret'},ctx);
  const F=[];const k0=mv.s.v,k1=mx.s.v;let seed=mv.w;for(let k=0;k<=22;k++){const vt=k0+(k1-k0)*k/22;const r=solve({goal:'ret',vmax:vt,seed},ctx);seed=r.w;F.push({v:r.s.v,r:r.s.r,w:r.w})}
  F.sort((a,b)=>a.v-b.v);const Fc=[];F.forEach(p=>{if(!Fc.length||p.r>Fc[Fc.length-1].r+1e-6)Fc.push(p)});
  let ms=Fc.reduce((b,p)=>(p.r-M.rf)/p.v>(b.r-M.rf)/b.v?p:b,Fc[0]);const msr=solve({goal:'sharpe',seed:ms.w},ctx);
  const frAt=v=>{if(v<=Fc[0].v)return Fc[0].r;for(let i=1;i<Fc.length;i++)if(v<=Fc[i].v){const a=Fc[i-1],b=Fc[i];return a.r+(b.r-a.r)*(v-a.v)/((b.v-a.v)||1)}return Fc[Fc.length-1].r};
  const mc=s.mc||null;const rec=solve({goal:'ret',vmax:P.vol,hi:P.hi,lo:P.lo,mc},ctx);
  const sameRisk=frAt(A.v),gap=Math.max(0,sameRisk-A.r),lessV=solve({goal:'minv',rmin:A.r},ctx);
  const eff=sameRisk-M.rf>0.01?Math.max(0,Math.min(100,(A.r-M.rf)/(sameRisk-M.rf)*100)):100;const effT=(()=>{const f=frAt(TG.v);return f-M.rf>0.01?Math.max(0,Math.min(100,(TG.r-M.rf)/(f-M.rf)*100)):100})();
  const intlI=g.indexOf('Internacional');
  const OS={risk:{goal:'ret',vmax:A.v},less:{goal:'ret',vmax:A.v*0.85},ret:{goal:'minv',rmin:A.r+1},intl:{goal:'ret',vmax:A.v*1.05,lo:{'Internacional':Math.max(10,cw[intlI]*100+5)}},liq:{goal:'ret',vmax:A.v,lmin:30},vol:{goal:'ret',vmax:s.vt??A.v}};
  const os=OS[s.obj]||OS.risk;os.hi=Object.assign({},P.hi,os.hi||{});os.lo=Object.assign({},P.lo,os.lo||{});os.mc=mc;const ch=solve(os,ctx);
  const r=rng(7),cloud=[];const fr=g.map((k,i)=>!fixed[i]&&!(k==='Outros'));const fsum=1-cw.reduce((t,x,i)=>t+(fixed[i]?x:0),0);
  for(let k=0;k<900;k++){const e=g.map((x,i)=>fr[i]?Math.pow(-Math.log(r()+1e-9),1.6):0),t=e.reduce((a,b)=>a+b,0)||1;const w=g.map((x,i)=>fixed[i]?cw[i]:(x==='Outros'?0:e[i]/t*(fsum-(fixed[g.indexOf('Outros')]?0:0))));const q=st(w,M);cloud.push([q.v,q.r])}
  const rc=g.map((k,i)=>{let m=0;for(let j=0;j<N;j++)m+=M.cv[i][j]*cw[j];return A.v>0?cw[i]*m/(A.v*A.v)*100:0});
  return {M,fin,cw,T,A,TG,mv,ms:msr,rec,ch,F:Fc,cloud,gap,sameRisk,lessV,eff,effT,rc,fixed,P,s,ok:ch.ok}}
function ptsSVG(R){const W0=600,H0=380,L=52,B=44,Rr=18,Tp=18;const xs=[...R.cloud.map(c=>c[0]),R.A.v,R.TG.v,...R.F.map(p=>p.v)],ys=[...R.cloud.map(c=>c[1]),R.A.r,R.TG.r,R.M.rf,...R.F.map(p=>p.r)];
  const foc=[R.A.v,R.TG.v,R.rec.s.v,R.ch.s.v,R.ms.s.v,R.mv.s.v,R.P.vol];let x0=0,x1=Math.min(Math.max(...xs)*1.05,Math.max(...foc)*1.7+1.5);const inX=v=>v<=x1;const ysv=[...R.cloud.filter(c=>inX(c[0])).map(c=>c[1]),R.A.r,R.TG.r,R.M.rf,...R.F.filter(p=>inX(p.v)).map(p=>p.r),R.rec.s.r,R.ch.s.r,R.ms.s.r];let y0=Math.min(...ysv)-0.3,y1=Math.max(...ysv)+0.4;const X=v=>L+(v-x0)/(x1-x0)*(W0-L-Rr),Y=v=>H0-B-(v-y0)/(y1-y0)*(H0-B-Tp);
  const tk=(a,b,nn)=>{const s=(b-a)/nn;return Array.from({length:nn+1},(_,i)=>a+s*i)};
  const grid=tk(x0,x1,5).map(v=>`<line x1="${X(v)}" x2="${X(v)}" y1="${Tp}" y2="${H0-B}" class="mkg"/><text x="${X(v)}" y="${H0-B+16}" text-anchor="middle" class="mkt">${f1(v)}%</text>`).join('')+tk(y0,y1,5).map(v=>`<line x1="${L}" x2="${W0-Rr}" y1="${Y(v)}" y2="${Y(v)}" class="mkg"/><text x="${L-6}" y="${Y(v)+4}" text-anchor="end" class="mkt">${f1(v)}%</text>`).join('');
  const cl=R.cloud.filter(c=>inX(c[0])).map(c=>`<circle cx="${X(c[0]).toFixed(1)}" cy="${Y(c[1]).toFixed(1)}" r="1.3" class="mkc"/>`).join('');
  const FF=R.F.filter((p,i)=>inX(p.v)||(i>0&&inX(R.F[i-1].v)));const fp='M'+FF.map(p=>X(p.v).toFixed(1)+' '+Y(p.r).toFixed(1)).join(' L');const mkfaArea=FF.length?fp+' L'+X(FF[FF.length-1].v).toFixed(1)+' '+(H0-B)+' L'+X(FF[0].v).toFixed(1)+' '+(H0-B)+' Z':'';
  const ms=R.ms.s,sl=(ms.r-R.M.rf)/(ms.v||1),cx1=x1;const cml=`<line x1="${X(0)}" y1="${Y(R.M.rf)}" x2="${X(cx1)}" y2="${Y(Math.min(y1,R.M.rf+sl*cx1))}" class="mkcml"/>`;
  const P=[['cur','Carteira atual',R.A,'#4ea3ff'],['tgt','Alvo do rebalanceamento',R.TG,'#c08cff'],['mv','Mínima variância',R.mv.s,'#3fcf7a'],['ms','Máximo Sharpe',ms,'#ffc531'],['rec','Recomendada · '+R.s.prof,R.rec.s,'#ffffff'],['ch','Cenário: '+(OBJ.find(o=>o[0]===R.s.obj)||OBJ[0])[1],R.ch.s,'#ff6fa8']];
  const lab={cur:'Atual',tgt:'Alvo',mv:'Mín. var.',ms:'Máx. Sharpe',rec:'Recomendada',ch:'Cenário'};
  /* rótulos sem sobreposição: pontos iguais juntam o nome; rótulos próximos descem em degraus */
  const grp=[];P.forEach(p=>{const q=p[2],g0=grp.find(x=>Math.abs(X(x.q.v)-X(q.v))<4&&Math.abs(Y(x.q.r)-Y(q.r))<4);if(g0)g0.ks.push(p);else grp.push({q,ks:[p]})});
  const placed=[];grp.sort((a,b)=>Y(a.q.r)-Y(b.q.r)).forEach(gp=>{let lx=X(gp.q.v)+12,ly=Y(gp.q.r)+4;const txt=gp.ks.map(p=>lab[p[0]]).join(' = '),wd=txt.length*7;if(lx+wd>W0-Rr){lx=X(gp.q.v)-12-wd}let guard=0;while(placed.some(o=>Math.abs(o.y-ly)<14&&lx<o.x+o.w&&o.x<lx+wd)&&guard++<12)ly+=14;placed.push({x:lx,y:ly,w:wd});gp.lx=lx;gp.ly=ly;gp.txt=txt});
  const pts=grp.map(gp=>{const q=gp.q;return gp.ks.map(([k,t,qq,c],ii)=>`<g class="mkp ${R.s.sel===k?'on':''}" data-mksel="${k}" tabindex="0" role="button" aria-label="${t}: retorno ${f1(q.r)}%, risco ${f1(q.v)}%"><title>${t}\nRetorno esperado ${f2(q.r)}% a.a. · Volatilidade ${f2(q.v)}% a.a. · Sharpe ${f2(q.sh)}</title><circle cx="${X(q.v)}" cy="${Y(q.r)}" r="${(R.s.sel===k?9:7)-ii*2.5}" fill="${c}" stroke="#0b1424" stroke-width="2"/></g>`).join('')+`<text x="${gp.lx}" y="${gp.ly}" class="mkl">${gp.ks.map((p,ii)=>`<tspan fill="${p[3]}">${ii?' = ':''}${lab[p[0]]}</tspan>`).join('')}</text>`}).join('');
  const arrow=R.gap>0.05?`<line x1="${X(R.A.v)}" y1="${Y(R.A.r)}" x2="${X(R.A.v)}" y2="${Y(R.sameRisk)+9}" class="mkar" marker-end="url(#mkah)"/>`:'';
  return `<svg viewBox="0 0 ${W0} ${H0}" class="mksvg" role="img" aria-label="Fronteira eficiente: retorno esperado por volatilidade"><defs><marker id="mkah" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="#9fd3ff"/></marker><linearGradient id="mkfg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc247" stop-opacity="0.2"/><stop offset="1" stop-color="#ffc247" stop-opacity="0"/></linearGradient></defs>${grid}${cl}${cml}${mkfaArea?('<path d="'+mkfaArea+'" class="mkfa"/>'):''}<path d="${fp}" class="mkf"/>${arrow}${pts}<text x="${(L+W0-Rr)/2}" y="${H0-6}" text-anchor="middle" class="mkax">Risco · volatilidade anualizada</text><text transform="translate(13 ${(H0-B+Tp)/2}) rotate(-90)" text-anchor="middle" class="mkax">Retorno esperado ao ano</text></svg>`}
function bar(w){return `<div class="mkbar">${G().map((k,i)=>w[i]>0.0005?`<i style="width:${(w[i]*100).toFixed(2)}%;background:${COL[k]}" title="${k}: ${pc(w[i]*100)}"></i>`:'').join('')}</div>`}
function json(R){const g=G(),wm=w=>Object.fromEntries(g.map((k,i)=>[k,+(w[i]*100).toFixed(2)]));const pf=(w,s)=>({expected_return:+s.r.toFixed(2),volatility:+s.v.toFixed(2),sharpe_ratio:+s.sh.toFixed(3),weights:wm(w)});
  return {units:'% a.a. (retorno e volatilidade); pesos em % do patrimônio financeiro',portfolio_summary:{total_value:+R.fin.toFixed(2),expected_return:+R.A.r.toFixed(2),volatility:+R.A.v.toFixed(2),sharpe_ratio:+R.A.sh.toFixed(3),risk_profile:R.s.prof,data_as_of:MK.asof,efficiency_score:Math.round(R.eff)},
    efficient_frontier:{points:R.F.map(p=>({expected_return:+p.r.toFixed(2),volatility:+p.v.toFixed(2),weights:wm(p.w)}))},
    portfolios:{current:pf(R.cw,R.A),target_rebalance:pf(R.T,R.TG),minimum_variance:pf(R.mv.w,R.mv.s),maximum_sharpe:pf(R.ms.w,R.ms.s),recommended:pf(R.rec.w,R.rec.s),scenario:Object.assign(pf(R.ch.w,R.ch.s),{objective:R.s.obj,feasible:R.ch.ok})},
    correlation_matrix:Object.fromEntries(g.map((a,i)=>[a,Object.fromEntries(g.map((b,j)=>[b,MK.corr[i][j]]))])),
    allocation_comparison:Object.fromEntries(g.map((k,i)=>[k,{current:+(R.cw[i]*100).toFixed(2),recommended:+(R.rec.w[i]*100).toFixed(2),diff_pp:+((R.rec.w[i]-R.cw[i])*100).toFixed(2)}])),
    risk_analysis:g.map((k,i)=>({group:k,weight:+(R.cw[i]*100).toFixed(2),risk_contribution:+R.rc[i].toFixed(2)})).filter(x=>x.weight>0),
    limitations:LIM.map(x=>x.replace(/<[^>]+>/g,'')),assumptions:{cdi:R.M.rf,expected_return:Object.fromEntries(g.map((k,i)=>[k,R.M.mu[i]])),volatility:Object.fromEntries(g.map((k,i)=>[k,R.M.sd[i]]))}}}
const LIM=['Análise por <b>grupo de ativos</b>, não por ativo: dentro de cada grupo os ativos podem ter riscos bem diferentes.','Retornos, volatilidades e correlações são <b>premissas da casa</b> (editáveis abaixo), não histórico do cliente nem promessa de resultado.','Correlações mudam com o tempo, principalmente em crises: o benefício da diversificação pode ser menor quando mais se precisa dele.','Renda fixa usa o retorno esperado do carrego; a marcação a mercado e o risco de crédito de cada emissor não estão no modelo.','Não considera custos de troca, come-cotas, IR na venda, carência e prazo de resgate. Confira antes de executar.','Imóveis e participações ficam de fora (mesma base do rebalanceamento).'];
mkHTML=function(){const C=W.conf;if(!C||!C.assets||!C.assets.length)return '';let R;try{R=compute()}catch(e){return `<div class="empty">Não foi possível calcular a fronteira eficiente: ${esc(String(e.message||e))}</div>`}
  const g=G(),s=R.s,sel=s.sel,curS=R.A;mkR=R;
  const effC=R.eff>=85?'ok':R.eff>=65?'mid':'low';
  const money=R.gap*R.fin/100,lessPct=R.lessV.ok&&R.A.v>0?(1-R.lessV.s.v/R.A.v)*100:0;
  const cols=[['cur','Atual',R.cw,R.A],['tgt','Alvo do rebalanceamento',R.T,R.TG],['mv','Mínima variância',R.mv.w,R.mv.s],['ms','Máximo Sharpe',R.ms.w,R.ms.s],['rec','Recomendada · '+s.prof,R.rec.w,R.rec.s],['ch','Cenário escolhido',R.ch.w,R.ch.s]];
  const big=w=>{let b=0;w.forEach((x,i)=>{if(x>w[b])b=i});return `${g[b]} ${pc(w[b]*100)}`};
  const row=(l,f,hint)=>`<tr><th scope="row">${l}${hint?`<small>${hint}</small>`:''}</th>${cols.map(c=>`<td class="num ${sel===c[0]?'sel':''}">${f(c)}</td>`).join('')}</tr>`;
  const dlt=(v,b,inv)=>{const d=v-b;if(Math.abs(d)<0.05)return '';const good=inv?d<0:d>0;return ` <span class="mkd ${good?'up':'dn'}">${d>0?'+':''}${f1(d)}</span>`};
  const selC=cols.find(c=>c[0]===sel)||cols[4];
  const obj=OBJ.find(o=>o[0]===s.obj)||OBJ[0];
  const vlo=R.mv.s.v,vhi=R.F[R.F.length-1].v,vt=s.vt??R.A.v;
  const hm=`<table class="mkhm" aria-label="Matriz de correlação entre os grupos"><thead><tr><th></th>${g.map(k=>`<th title="${k}"><span>${k.split(' ')[0]}</span></th>`).join('')}</tr></thead><tbody>${g.map((a,i)=>`<tr><th scope="row">${a}</th>${g.map((b,j)=>{const c=MK.corr[i][j],al=Math.abs(c);return `<td style="background:${c>=0?`rgba(208,96,46,${(al*0.85).toFixed(2)})`:`rgba(46,95,184,${(al*1.6).toFixed(2)})`};color:${al>.55?'#fff':'inherit'}" title="${a} × ${b}: ${f2(c)}">${f2(c)}</td>`}).join('')}</tr>`).join('')}</tbody></table>`;
  const rcRows=g.map((k,i)=>({k,w:R.cw[i]*100,c:R.rc[i]})).filter(x=>x.w>0.05).sort((a,b)=>b.c-a.c);
  return `<div class="mkhead"><div><span class="mkey">Novo · Inteligência de portfólio</span><h2>Fronteira eficiente (Markowitz)</h2><p class="sub">Onde a carteira do cliente está em relação às melhores combinações de risco e retorno, com os mesmos grupos do rebalanceamento acima. Escolha um objetivo, compare e aplique como alvo.</p></div>
  <div class="mkctl"><label>Perfil de suitability<select id="mkProf">${Object.keys(PROF).map(p=>`<option ${p===s.prof?'selected':''}>${p}</option>`).join('')}</select></label><label>Mudança máxima por grupo<select id="mkMc">${[[10,'10 p.p.'],[20,'20 p.p.'],[30,'30 p.p.'],[0,'Sem limite']].map(([v,l])=>`<option value="${v}" ${(s.mc||0)===v?'selected':''}>${l}</option>`).join('')}</select></label><label>CDI (premissa)<span class="mkin"><input id="mkCdi" inputmode="decimal" value="${f2(s.cdi)}"> % a.a.</span></label></div></div>
  <div class="mkhero">
    <div class="mkk mkeff ${effC}"><small>Eficiência da carteira</small><b>${Math.round(R.eff)}<em>/100</em></b><div class="mkmeter"><i style="width:${R.eff.toFixed(1)}%"></i></div><p>${R.eff>=85?'Perto da fronteira: pouco a ganhar só trocando a alocação entre grupos.':R.eff>=65?'Há espaço para melhorar a relação risco e retorno.':'A carteira está longe da fronteira: a mesma oscilação poderia render bem mais.'}</p></div>
    <div class="mkk"><small>Com o mesmo risco de hoje</small><b>+${f1(R.gap)} <em>p.p. ao ano</em></b><p>≈ <strong>${brl0(money)}</strong> a mais por ano em retorno esperado sobre ${fmtMoney(R.fin)}.</p></div>
    <div class="mkk"><small>Para render o mesmo que hoje</small><b>−${f1(Math.max(0,lessPct))}% <em>de oscilação</em></b><p>Volatilidade de ${pc(R.A.v)} para ${pc(R.lessV.s.v)} ao ano, com o mesmo retorno esperado de ${pc(R.A.r)}.</p></div>
    <div class="mkk"><small>Alvo do rebalanceamento acima</small><b>${Math.round(R.effT)}<em>/100</em> ${R.effT>R.eff+0.5?'<span class="mkd up">melhora</span>':R.effT<R.eff-0.5?'<span class="mkd dn">piora</span>':'<span class="mkd">igual</span>'}</b><p>Retorno ${pc(R.TG.r)} · risco ${pc(R.TG.v)}. Mexa nas barras de Alvo e veja o ponto roxo andar no gráfico.</p></div>
  </div>
  <div class="mkgrid">
    <div class="mkcard mkwhat"><h3>E se a carteira fosse diferente?</h3><p class="mut">Escolha o que o cliente quer. A carteira é recalculada respeitando o perfil ${esc(s.prof)} e os grupos marcados com <b>Manter</b>.</p>
      <div class="mkobj" role="radiogroup" aria-label="Objetivo do cliente">${OBJ.map(o=>`<button type="button" role="radio" aria-checked="${o[0]===s.obj}" data-mkobj="${o[0]}" title="${o[2]}">${o[1]}</button>`).join('')}</div>
      ${s.obj==='vol'?`<label class="mkvr">Volatilidade desejada: <b id="mkVtL">${pc(vt)}</b><input type="range" id="mkVt" min="${vlo.toFixed(2)}" max="${vhi.toFixed(2)}" step="0.05" value="${Math.min(vhi,Math.max(vlo,vt)).toFixed(2)}"></label>`:`<p class="mkoh">${obj[2]}</p>`}
      ${R.ok?'':'<p class="mkwarn">Não existe carteira que cumpra todas as restrições juntas (perfil, Manter e objetivo). Mostramos a mais próxima.</p>'}
      <div class="mkmini"><div><small>Retorno esperado</small><b>${pc(R.ch.s.r)}</b>${dlt(R.ch.s.r,curS.r)}</div><div><small>Volatilidade</small><b>${pc(R.ch.s.v)}</b>${dlt(R.ch.s.v,curS.v,1)}</div><div><small>Sharpe</small><b>${f2(R.ch.s.sh)}</b></div><div><small>Liquidez D+1</small><b>${pc(R.ch.s.l)}</b></div></div>
      <table class="mkwt"><thead><tr><th>Grupo</th><th class="num">Hoje</th><th class="num">Cenário</th><th class="num">Mudança</th></tr></thead><tbody>${g.map((k,i)=>{if(R.cw[i]<0.0005&&R.ch.w[i]<0.0005)return '';const d=(R.ch.w[i]-R.cw[i])*100,v=d*R.fin/100;return `<tr><td><i class="mksw" style="background:${COL[k]}"></i>${k}${R.fixed[i]?' <span class="mkpin">Manter</span>':''}</td><td class="num">${pc(R.cw[i]*100)}</td><td class="num"><b>${pc(R.ch.w[i]*100)}</b></td><td class="num ${Math.abs(d)<0.1?'':d>0?'up-t':'down-t'}">${Math.abs(d)<0.1?'—':(d>0?'+':'')+f1(d)+' p.p.<small>'+(v>0?'Aumentar ':'Reduzir ')+brl0(Math.abs(v))+'</small>'}</td></tr>`}).join('')}</tbody></table>
      <div class="mkacts"><button class="btn pri sm" data-mkapply="ch">Aplicar como alvo no rebalanceamento</button></div></div>
    <div class="mkcard mkdark"><div class="mkch"><h3>Risco × retorno</h3><div class="mkleg"><span><i class="ln"></i>Fronteira eficiente</span><span><i class="ds"></i>Linha de mercado de capitais</span><span><i class="dt"></i>Carteiras possíveis</span></div></div>${ptsSVG(R)}<p class="mkcap">Retorno ${pc(selC[3].r)} · Risco ${pc(selC[3].v)} · Sharpe ${f2(selC[3].sh)} — <b>${selC[1]}</b>. Toque num ponto para destacar a carteira na tabela.</p></div>
  </div>
  <div class="mkcard"><h3>Comparativo de cenários</h3><div class="tscroll"><table class="mkcmp"><thead><tr><th></th>${cols.map(c=>`<th class="num ${sel===c[0]?'sel':''}"><button type="button" data-mksel="${c[0]}">${c[1]}</button></th>`).join('')}</tr></thead><tbody>
    ${row('Retorno esperado',c=>pc(c[3].r)+(c[0]==='cur'?'':dlt(c[3].r,curS.r)),'% ao ano')}
    ${row('Volatilidade',c=>pc(c[3].v)+(c[0]==='cur'?'':dlt(c[3].v,curS.v,1)),'% ao ano')}
    ${row('Índice de Sharpe',c=>f2(c[3].sh),'acima do CDI por unidade de risco')}
    ${row('Pior cenário em 1 ano',c=>pc(c[3].worst),'95% de confiança')}
    ${row('Liquidez D+1',c=>pc(c[3].l),'resgatável em até 1 dia útil')}
    ${row('Maior grupo',c=>big(c[2]))}
    <tr><th scope="row">Alocação</th>${cols.map(c=>`<td class="${sel===c[0]?'sel':''}">${bar(c[2])}</td>`).join('')}</tr>
    <tr><th scope="row"></th>${cols.map(c=>`<td class="${sel===c[0]?'sel':''}">${c[0]==='cur'||c[0]==='tgt'?'':`<button class="linkbtn" data-mkapply="${c[0]}">Aplicar como alvo</button>`}</td>`).join('')}</tr>
  </tbody></table></div><div class="mklg">${g.map(k=>`<span><i class="mksw" style="background:${COL[k]}"></i>${k}</span>`).join('')}</div></div>
  <div class="mkgrid">
    <div class="mkcard"><h3>Quem traz o risco da carteira</h3><p class="mut">Peso de cada grupo no patrimônio comparado com a parte da oscilação total que ele causa.</p>
      <div class="mkrc">${rcRows.map(x=>`<div class="mkrr"><span>${x.k}</span><div class="mkrb"><i class="w" style="width:${Math.min(100,x.w)}%"></i><i class="c" style="width:${Math.min(100,Math.max(0,x.c))}%;background:${COL[x.k]}"></i></div><b>${pc(x.c)}</b>${x.c>x.w*1.5&&x.c>10?'<em class="mkflag">risco desproporcional</em>':''}</div>`).join('')}</div>
      <p class="fine">Barra cinza: peso no patrimônio. Barra colorida: contribuição para a volatilidade.</p></div>
    <div class="mkcard"><h3>Correlação entre os grupos</h3><p class="mut">Perto de 1: sobem e caem juntos. Perto de 0 ou negativo: um compensa o outro, e é aí que a diversificação reduz o risco.</p><div class="tscroll">${hm}</div></div>
  </div>
  <details class="mkcard mkprem"><summary><b>Premissas da casa</b> · editáveis · data-base ${MK.asof}</summary><div class="tscroll"><table class="mkpt"><thead><tr><th>Grupo</th><th class="num">Retorno esperado (% a.a.)</th><th class="num">Volatilidade (% a.a.)</th><th class="num">Liquidez D+1</th></tr></thead><tbody>${g.map((k,i)=>`<tr><td><i class="mksw" style="background:${COL[k]}"></i>${k}</td><td class="num"><input data-mkmu="${k}" inputmode="decimal" value="${f2(R.M.mu[i])}" aria-label="Retorno esperado de ${k}"></td><td class="num"><input data-mkvol="${k}" inputmode="decimal" value="${f2(R.M.sd[i])}" aria-label="Volatilidade de ${k}"></td><td class="num">${pc((MK.liq[k]||0)*100)}</td></tr>`).join('')}</tbody></table></div>
    <p class="fine">Retorno esperado = CDI + prêmio do grupo. Ao mudar o CDI, os prêmios se mantêm. Limites do perfil ${esc(s.prof)}: volatilidade até ${pc(R.P.vol)}${Object.entries(R.P.hi).map(([k,v])=>`, ${k} até ${v}%`).join('')}${Object.entries(R.P.lo).map(([k,v])=>`, ${k} pelo menos ${v}%`).join('')}.</p><button class="linkbtn" data-mkreset>Voltar às premissas da casa</button></details>
  <details class="mkcard mkprem"><summary><b>Limitações</b> e saída para o agente (JSON)</summary><ul class="mklim">${LIM.map(x=>`<li>${x}</li>`).join('')}</ul><div class="mkacts"><button class="btn sm" data-mkjson>Copiar JSON do agente</button></div><pre class="mkjs">${esc(JSON.stringify(json(R),null,1)).slice(0,6000)}</pre></details>
  <p class="fine">Simulação com premissas declaradas. Não é recomendação de investimento: passa pelo perfil de suitability do cliente, pela política da casa e pela aprovação exigida antes de chegar ao cliente. Retorno esperado não é retorno garantido.</p>`};
/* Sugestões de ativos por grupo (script de sugestões da V6_23) */
var INSTN={xp:'XP',itau:'Itaú',santander:'Santander',safra:'Safra'};
// model types e seus campos-chave (como na Biblioteca de ativos)
var MTYPE={
  emissao:{label:'Emissão bancária',fields:'Código CETIP · emissor · indexador · vencimento'},
  tesouro:{label:'Tesouro',fields:'Código SELIC · ISIN · vencimento'},
  credito:{label:'Crédito privado',fields:'Código CETIP · ISIN'},
  fundos:{label:'Fundos',fields:'CNPJ do fundo'},
  rv:{label:'Renda variável',fields:'Ticker · ISIN'},
  caixa:{label:'Caixa',fields:'Instituição · conta'}
};
// cada ativo traz apenas os campos do seu model type
function A(mtype,inst,nome,cod,qtd,preco,extra){var o={mtype:mtype,inst:inst,nome:nome,cod:cod||'',qtd:qtd,preco:preco,cnpj:'',ctip:'',isin:'',conta:''};if(extra)for(var k in extra)o[k]=extra[k];return o;}
var SUGEST={};
SUGEST['Renda fixa']=[
  A('emissao','xp','CDB XP 108% CDI · 2029','',260,1000,{ctip:'CDB29XP108B7'}),
  A('emissao','itau','LCA Itaú 97% CDI · 2028 (isenta)','',200,1000,{ctip:'LCA28ITU97K2'}),
  A('tesouro','xp','Tesouro Selic 2029','SELIC2029',150,1000,{isin:'BRSTNCLF1R56'}),
  A('tesouro','itau','Tesouro IPCA+ 2035','NTNB2035',120,1000,{isin:'BRSTNCNTB7I0'}),
  A('credito','xp','CRA Agro BTG 2031','',100,1000,{ctip:'CRA023000HWK',isin:'BRCRABTG0H21'}),
  A('credito','santander','Debênture Energia IPCA+ 2030','',150,1000,{ctip:'DEBENERG030X',isin:'BRENERDEB0R2'})
];
SUGEST['Fundos e previdência']=[
  A('fundos','xp','XP Macro Plus FIM',' ',1200,220.5,{cnpj:'30.123.456/0001-77'}),
  A('fundos','itau','Itaú Hedge Plus FIM',' ',900,310.2,{cnpj:'10.987.654/0001-22'})
];
SUGEST['Ações']=[
  A('rv','xp','ITSA4 (Itaúsa PN)','ITSA4',12000,11.3,{isin:'BRITSAACNPR8'}),
  A('rv','xp','BOVA11 (ETF Ibovespa)','BOVA11',1800,122.4,{isin:'BRBOVACTF007'})
];
SUGEST['Internacional']=[
  A('rv','xp','IVVB11 (ETF S&P 500)','IVVB11',700,360.7,{isin:'BRIVVBCTF002'}),
  A('rv','itau','AAPL34 (BDR Apple)','AAPL34',3000,58.2,{isin:'BRAAPLBDR004'})
];
SUGEST['Imobiliário']=[
  A('rv','xp','XPML11 (FII shoppings)','XPML11',2200,107.5,{isin:'BRXPMLCTF007'}),
  A('rv','santander','HGLG11 (FII logística)','HGLG11',1300,158.4,{isin:'BRHGLGCTF003'})
];
SUGEST['Caixa']=[
  A('caixa','xp','Saldo em conta XP','',1,120000,{conta:'3366116'}),
  A('caixa','itau','CDB Itaú liquidez diária 100% CDI','',200,1000,{ctip:'CDBLIQITU01',mtype:'caixa'}),
  A('tesouro','xp','Tesouro Selic 2027 (reserva)','SELIC2027',90,1000,{isin:'BRSTNCLF1R23'})
];
SUGEST['Outros']=[
  A('credito','xp','COE XP Capital Protegido','',120,1000,{ctip:'COEXPCP0001',isin:'BRCOEXP00012'}),
  A('credito','safra','CRI Safra Imob 2032','',90,1000,{ctip:'CRISAF032HW',isin:'BRCRISAF0321'})
];
/* camada da V6 (linha 4624): sem o controle interno e sem o botão de excluir a seção */
function stratHTML(){return stratHTML0.apply(this,arguments).replace(/<details class="panel s-int">[\s\S]*?<\/details>/,'').replace('<span class="s-tag del">EXCLUIR</span>','').replace('<button class="btn sm" data-act="strat-del">Excluir seção</button>','');}
function brl(n){return 'R$ '+Number(n).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});}
/** Conteúdo da janela de sugestões (openFor da V6_23). */
function sgHTML(gi){
  var grp=GROUPS[gi]||'Outros';var list=SUGEST[grp]||SUGEST['Outros'];
  var order=[],by={};list.forEach(function(a,ix){if(!by[a.mtype]){by[a.mtype]=[];order.push(a.mtype);}by[a.mtype].push([a,ix]);});
  var body=order.map(function(mt){
    var mi=MTYPE[mt]||{label:mt,fields:''};
    var rows=by[mt].map(function(pair){var a=pair[0],ix=pair[1],total=a.qtd*a.preco;
      return '<label class="sgitem"><input type="checkbox" data-sgi="'+ix+'" checked><span><span class="sgnome"><span class="sginst">'+(INSTN[a.inst]||a.inst)+'</span>'+esc(a.nome)+'</span><span class="sgmeta">'+esc(a.cod||a.ctip||a.cnpj||a.isin||a.conta)+' · '+a.qtd.toLocaleString('pt-BR')+' × '+brl(a.preco)+'</span></span><span class="sgval">'+brl(total)+'</span></label>';}).join('');
    return '<div class="sgmt"><div class="sgmt-h"><b>'+esc(mi.label)+'</b><small>'+esc(mi.fields)+'</small></div>'+rows+'</div>';
  }).join('');
  return '<div class="sgmodal-bk" data-act="sg-close"></div><div class="sgmodal-card" role="dialog" aria-modal="true"><button class="sgmodal-x" data-act="sg-close" aria-label="Fechar">×</button><h3>Sugestões para '+esc(grp)+'</h3><p class="sub">Ativos da base da XP e de outras instituições (Itaú, Santander, Safra), por model type. Cada ativo traz só os campos do seu tipo.</p>'+body+'<div class="sgacts"><button type="button" class="btn" data-act="sg-close">Cancelar</button><button type="button" class="btn pri" data-act="sg-add">Adicionar à conferência</button></div></div>';
}
/** Inclui na carteira os ativos sugeridos marcados (doAdd da V6_23). Devolve quantos entraram. */
function sgAdd(C,gi,idx){
  var grp=GROUPS[gi]||'Outros';var list=SUGEST[grp]||SUGEST['Outros'];
  var picks=idx.map(function(i){return list[i];}).filter(Boolean);
  picks.sort(function(a,b){return (a.mtype>b.mtype?1:a.mtype<b.mtype?-1:0);});
  var added=0;
  picks.forEach(function(a){var total=+(a.qtd*a.preco).toFixed(2);
    C.assets.push({id:'sg'+Date.now().toString(36)+(added++),inst:a.inst,file:'',cod:a.cod||'',nome:a.nome,classe:grp,mtype:a.mtype,dtEm:'',vlEm:0,dtCo:'',vlCo:0,qtd:a.qtd,preco:a.preco,total:total,cnpj:a.cnpj||'',ctip:a.ctip||'',isin:a.isin||'',conta:a.conta||'',low:{},_sugg:true,orig:{}});
  });
  return added;
}
export { sgHTML, sgAdd, insHTML, mkHTML, stratHTML, rebalRows, updateRebal, setTarget, tgtVals, tgtKeep, rebalBase, fitDeck, deckGo, buildReportFile, GROUPS, GROUP_OF, MK, S as mkS, json as mkJson, curOf };
