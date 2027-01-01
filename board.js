'use strict';
const $ = selector => document.querySelector(selector);
const dialog = $('dialog');
const format = (stamp, options) => new Date(stamp).toLocaleString('it-IT', {timeZone:'Australia/Sydney', ...options});
const time = stamp => format(stamp,{hour:'2-digit',minute:'2-digit'});
const day = stamp => format(stamp,{day:'numeric',month:'short'});
const when = stamp => day(stamp)+' · '+time(stamp);
const short = team => team.replace('South East Melbourne Phoenix','SE Melbourne Phoenix');
const state = {time_unknown:'Orario da confermare',postponed:'Rinviata',cancelled:'Annullata',unconfirmed:'In attesa di conferma',
  invalid_score:'Risultato da verificare',teams_unknown:'Squadre da confermare'};
function add(parent,tag,text='',cls='') {
  const node=document.createElement(tag);
  node.className=cls;
  node.textContent=text;
  parent.append(node);
  return node;
}
function deadline(g) {
  if (state[g.state]) return state[g.state];
  const start = Date.parse(g.start);
  if (g.score) return 'Finale · '+g.score.join(' – ');
  if (start<=Date.now()) return 'In attesa del risultato';
  const slot = start-Date.now()>86400000 ? 24 : 1;
  if (start-Date.now()<=3600000) return 'In attesa dei dati prepartita';
  return 'Prossima verifica · '+when(start-slot*3600000);
}
function tone(status) {
  return status==='Presa'?'hit':status==='Persa'?'miss':'wait';
}
function rate(record) {
  return record.rate==null?'—':record.rate.toLocaleString('it-IT')+'%';
}
function euros(cents,signed=false) {
  return (cents/100).toLocaleString('it-IT',{style:'currency',currency:'EUR',
    signDisplay:signed?'exceptZero':'auto'});
}

// Dates without an offset in the weekly manifest are Sydney calendar days.
const dateKey = stamp => new Intl.DateTimeFormat('sv-SE',{timeZone:'Australia/Sydney'}).format(new Date(stamp));
const today = () => dateKey(Date.now());
const longDay = stamp => format(stamp,{day:'numeric',month:'long'});
const kickoff = g => (dateKey(g.start)===today()?'Oggi':day(g.start))+' · '+time(g.start);
const capital = s => s[0].toUpperCase()+s.slice(1);
const compact = cents => euros(cents).replace(',00','');
const nameOf = team => nba ? team.split(' ').at(-1) : ({
  'South East Melbourne Phoenix':'SE Melbourne','Cairns Taipans':'Cairns','Sydney Kings':'Sydney',
  'Tasmania JackJumpers':'Tasmania','Perth Wildcats':'Perth','Adelaide 36ers':'Adelaide',
  'Illawarra Hawks':'Illawarra','Brisbane Bullets':'Brisbane'
})[team] || team;
const matchName = g => [g.home,g.away].map(t=>nameOf(t).replace('SE Melbourne','Phoenix')).join(' – ');
const chosen = g => g.picks[g.ticketIndex];
const pending = g => !g.score && ['scheduled','pregame'].includes(g.state) && Date.parse(g.start)>Date.now();
const exception = g => !g.score && Boolean(state[g.state]);
const cardLabel = g => g.score ? (chosen(g)?outcome(chosen(g)):'Finale') :
  pending(g)?(chosen(g)?'Programmata':nba&&g.prediction?'Pronostico':'Da fare'):deadline(g);
const outcome = p => 'Schedina '+p.status.toLowerCase();
const color = value => value>0?'gain':value<0?'loss':'';
const main = $('main');
let boards, nba=false, data, page='oggi', selected, past=false, markets=false, activeGame, other=false;
function icon(parent,id) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const use=document.createElementNS(svg.namespaceURI,'use');
  use.setAttribute('href','#'+id);
  svg.setAttribute('aria-hidden','true');
  svg.append(use);
  parent.append(svg);
}
function button(parent,label,cls,action) {
  const b=add(parent,'button',label,cls);
  b.onclick=action;
  return b;
}
function gameButton(parent,g,cls) {
  const b=button(parent,'',cls,()=>openGame(g));
  b.setAttribute('aria-haspopup','dialog');
  return b;
}
function toggle(parent,options,index,onchange) {
  options.forEach((text,i)=>{
    const b=button(parent,text,'',()=>{
      if (i===index) return;
      onchange(i);
      parent.isConnected ? parent.children[i].focus({preventScroll:true}) :
        main.querySelector('.switch').children[i].focus({preventScroll:true});
    });
    b.setAttribute('aria-pressed',String(i===index));
  });
}
function heading(box,title,label,route) {
  const row=add(box,'div','','heading');
  add(row,'h2',title);
  const link=button(row,label,'link',()=>go(route));
  icon(link,'arrow');
}
function fraction(record,noun=false) {
  const {won,lost}=record;
  if (!won && !lost) return 'Nessun esito';
  const unit=noun?(won===1?' schedina':' schedine'):'';
  return won+unit+(won===1?' presa':' prese')+' su '+(won+lost);
}
function pendingNote(sim) {
  return sim.pendingCents?compact(sim.pendingCents)+' in attesa, esclusi dal saldo':'Solo schedine concluse';
}
function statusBadge(parent,g) {
  const planned=pending(g) && chosen(g);
  const badge=add(parent,'span','','availability');
  if (pending(g)) {
    badge.classList.add(planned?'planned':'todo');
    icon(badge,planned?'calendar':'clock');
  } else if (g.score) badge.classList.add(tone(chosen(g)?.status));
  add(badge,'span',cardLabel(g));
}
function hero(g) {
  const b=gameButton(main,g,'hero');
  const ticket=chosen(g);
  add(b,'span',g.score?longDay(g.start)+' · Finale':kickoff(g)+' a Sydney');
  add(b,'strong',matchName(g));
  const link=add(b,'span',g.score?'Vedi risultato':ticket?'Apri schedina':nba&&g.prediction?'Pronostico':'Apri partita','cta');
  icon(link,'next');
  if (pending(g) && !ticket) return statusBadge(b,g);
  add(b,'span',g.score?g.score.join(' – '):pending(g)&&ticket?
    (ticket.parts?'Doppia':'Singola')+'  ·  Quota '+ticket.quote:cardLabel(g),'caption');
}
function home() {
  const {games,weekly}=data;
  const days=Array.from({length:7},(_,i)=>Date.parse(data.start)+86400000*i);
  if (!days.some(d=>dateKey(d)===selected)) selected=days.some(d=>dateKey(d)===today())?today():data.start;
  const focus=games.find(g=>pending(g) && dateKey(g.start)===today()) ||
    games.find(g=>!g.score && !exception(g) && dateKey(g.start)===today()) ||
    games.find(pending) || games.find(g=>!g.score && !exception(g)) || data.upcoming?.find(pending) ||
    games.filter(g=>g.score).at(-1);
  if (focus) hero(focus);
  const box=add(main,'section','','panel week');
  heading(box,'Settimana','Tutte le partite','partite');
  const strip=add(box,'div','','days');
  for (const stamp of days) {
    const key=dateKey(stamp);
    const count=games.filter(g=>dateKey(g.start)===key).length;
    const b=button(strip,'',count?'dot':'',()=>{
      selected=key;
      render();
      $('.days [aria-pressed=true]').focus({preventScroll:true});
    });
    b.setAttribute('aria-pressed',String(selected===key));
    b.setAttribute('aria-label',longDay(stamp)+' · '+count+(count===1?' partita':' partite'));
    add(b,'span',key===today()?'Oggi':capital(format(stamp,{weekday:'short'})));
    add(b,'b',format(stamp,{day:'numeric'}));
  }
  const fixtures=games.filter(g=>dateKey(g.start)===selected);
  if (!fixtures.length) add(box,'p',games.length?'Nessuna partita in questa giornata.':'Nessuna partita in calendario per questa settimana.','empty');
  for (const g of fixtures) {
    const row=gameButton(box,g,'fixture');
    add(row,'b',time(g.start));
    add(row,'span','','thumb');
    const info=add(row,'span');
    add(info,'strong',matchName(g));
    statusBadge(info,g);
    icon(row,'arrow');
  }
  const summary=add(main,'section','','panel overview');
  heading(summary,'Il mio bilancio','Dettagli','bilancio');
  const sim=weekly.simulation;
  add(summary,'strong',euros(sim.netCents,true),'chip '+color(sim.netCents));
  add(summary,'b',fraction(weekly.tickets,true));
  add(summary,'small',pendingNote(sim));
}
function gamesList() {
  const upcoming=data.games.filter(g=>!g.score && !exception(g));
  const changes=data.games.filter(exception);
  const closed=data.games.filter(g=>g.score).reverse();
  toggle(add(main,'div','','switch'),['In arrivo  '+upcoming.length,'Concluse  '+closed.length],
    Number(past),i=>{past=Boolean(i);render();});
  add(main,'div',day(data.start)+' – '+day(data.end)+'   ·   Orari di Sydney','range');
  if (past) {
    if (!closed.length) add(main,'p','Nessuna partita conclusa questa settimana.','empty');
    results(closed);
    if (data.recent?.length) {
      add(main,'h2','Risultati recenti','recent');
      add(main,'p','Fuori dal bilancio della settimana.');
      results(data.recent);
    }
    return;
  }
  if (!upcoming.length) add(main,'p','Nessuna partita in arrivo questa settimana.','empty');
  posters(upcoming);
  if (data.upcoming?.length) {
    add(main,'h2','Prossima settimana','date');
    add(main,'p','Queste partite conteranno nel prossimo bilancio.');
    posters(data.upcoming);
  }
  if (changes.length) {
    add(main,'h2','Variazioni e conferme','date');
    posters(changes);
  }
}
function posters(games) {
  const grid=add(main,'div','','gallery');
  games.forEach((g,i)=>{
    const card=gameButton(grid,g,'poster tile'+(i%4));
    const badge=add(card,'span','','badge');
    icon(badge,'clock');
    add(badge,'span',kickoff(g));
    add(card,'strong',nameOf(g.home));
    add(card,'strong',nameOf(g.away));
    statusBadge(card,g);
  });
}
function results(games) {
  if (!games.length) return;
  const grid=add(main,'div','','results');
  games.forEach((g,i)=>{
    const b=gameButton(grid,g,'panel finished');
    const art=add(b,'span','','panorama pic'+(i%2?3:2));
    const badge=add(art,'span','','badge');
    icon(badge,'calendar');
    add(badge,'span',day(g.start)+' · Finale');
    [g.home,g.away].forEach((team,j)=>{
      const row=add(b,'span','','score'+(g.score?.[j]>g.score?.[1-j]?' winner':''));
      add(row,'span',nameOf(team));
      add(row,'b',g.score?.[j]??'—');
    });
    const pick=chosen(g);
    const status=pick?.status || g.prediction?.status;
    const bar=add(b,'span','','outcome '+tone(status));
    if (tone(status)!=='wait') icon(bar,status==='Presa'?'check':'cross');
    add(bar,'b',pick?status:g.prediction?'Modello · '+status:'Nessuna schedina');
    if (g.simulation?.stakedCents) add(bar,'strong',euros(g.simulation.netCents,true));
    b.setAttribute('aria-label',[short(g.home),short(g.away),longDay(g.start),g.score?.join(' a '),
      pick?outcome(pick):'',bar.querySelector('strong')?.textContent || (!pick?bar.textContent:'')].join(' '));
  });
}

function summaryPanel(parent,weekly,byMarket) {
  const box=add(parent,'section','','panel summary');
  add(box,'h2',byMarket?'Tutte le previsioni':'Le mie schedine');
  const stats=byMarket?weekly.all:weekly.tickets;
  const top=add(box,'div','','performance');
  const ring=add(top,'div','','ring');
  ring.style.setProperty('--rate',(stats.rate??0)+'%');
  add(ring,'b',rate(stats));
  const numbers=add(top,'div');
  add(numbers,'strong',fraction(stats));
  const losses=stats.lost+(stats.lost===1?' persa':' perse');
  add(numbers,'p',losses+' · '+stats.pending+' in attesa'+
    (stats.void?' · '+stats.void+(stats.void===1?' annullata':' annullate'):''));
  if (byMarket) return;
  const sim=weekly.simulation;
  for (const [label,value] of [['Saldo netto',sim.netCents],['Puntato',sim.stakedCents],['Incassato',sim.returnedCents]]) {
    const net=label==='Saldo netto';
    const row=add(box,'div','',net?'line net':'line');
    add(row,'span',label);
    add(row,'strong',euros(value,net),net?color(value):'');
  }
  add(box,'p',pendingNote(sim),'notice');
}
function report() {
  toggle(add(main,'div','','switch'),['Schedine','Per tipo di giocata'],Number(markets),
    i=>{markets=Boolean(i);render();});
  const summary=data.weekly;
  add(main,'h2',longDay(data.start)+' – '+longDay(data.end),'period');
  add(main,'p',markets?'Percentuali sulle sole previsioni concluse':compact(summary.simulation.unitCents)+' simulati per schedina');
  summaryPanel(main,summary,markets);
  const box=add(main,'section','','panel breakdown');
  add(box,'h2',markets?'Risultati per tipo':'Ultimi risultati');
  if (markets) {
    const rows=Object.entries(summary.markets);
    if (!rows.length) add(box,'p','Le giocate compariranno dopo la prima scelta prepartita.');
    const types=add(box,'div');
    add(box,'p','Qui contano anche le singole. Il saldo include solo le mie schedine.','notice');
    let waiting;
    for (const [label,stats] of rows) {
      if (stats.rate===null && !waiting) {
        waiting=add(box,'div','','waiting');
        add(waiting,'h3','Senza esiti validi');
      }
      const details=add(stats.rate===null?waiting:types,'details');
      const row=add(details,'summary','','market');
      add(row,'span',label==='Totale'?'Totale punti':label);
      add(row,'strong',stats.rate===null?stats.pending?'In attesa':'Annullata':stats.won+' su '+(stats.won+stats.lost));
      add(row,'span',rate(stats));
      add(details,'p','Prese '+stats.won+' · Perse '+stats.lost+' · In attesa '+stats.pending+' · Annullate '+stats.void);
    }
  } else {
    const settled=data.games.filter(g=>g.simulation?.stakedCents).reverse();
    if (!settled.length) add(box,'p','Nessuna schedina conclusa per ora.');
    for (const g of settled) {
      const b=gameButton(box,g,'result');
      add(b,'span',matchName(g));
      add(b,'strong',euros(g.simulation.netCents,true),color(g.simulation.netCents));
      icon(b,'arrow');
    }
  }
}
function balance(picks) {
  // A double can include the same selections. Never add it to the singles.
  const singles=picks.filter(p=>['Vincente','Totale','Handicap','Giocatore'].includes(p.market));
  const count=status=>singles.filter(p=>p.status===status).length;
  const won=count('Presa'), settled=won+count('Persa');
  const parts=[settled ? 'Singole prese '+won+' su '+settled : 'Singole'];
  if (count('In attesa')) parts.push(count('In attesa')+' in attesa');
  if (count('Annullata')) parts.push(count('Annullata')+(count('Annullata')===1?' annullata':' annullate'));
  const periods=picks.filter(p=>['Primo quarto','Primo tempo'].includes(p.market));
  if (periods.length) {
    const graded=periods.filter(p=>['Presa','Persa'].includes(p.status));
    parts.push(graded.length?'Parziali presi '+graded.filter(p=>p.status==='Presa').length+' su '+graded.length:'Parziali in attesa');
  }
  for(const p of picks.filter(p=>p.market==='Doppia')) parts.push('Doppia '+p.status.toLowerCase());
  return parts.join(' · ');
}
function forecast(out,p) {
  const box=add(out,'div','','forecast '+tone(p.status));
  add(box,'div','Vincente del modello','eyebrow');
  add(box,'strong',short(p.team)+' · '+p.chance+'%');
  if (p.team!=='Equilibrio') add(box,'b',p.status);
  add(box,'small','Punteggio previsto '+p.score+' · '+when(p.at));
}
function prices(out,g,market) {
  const rows=g.prices.filter(p=>p.market===market);
  if (!rows.length) return;
  const details=add(out,'details','',market==='Vincente'?'more':'');
  const label=add(details,'summary',market);
  add(label,'small',rows.length+(rows.length===1?' quota':' quote'));
  for (const p of rows) {
    const box=add(details,'div','','price');
    add(box,'small',p.book+' · '+when(p.at),'muted');
    add(box,'p',p.text);
  }
}
function analysis(out,g) {
  if (!g.picks.length && !g.prediction) return;
  const details=add(out,'details','','analysis');
  add(details,'summary','Statistiche e orari delle scelte');
  if (g.prediction) {
    const model=add(details,'div','','price');
    const p=g.prediction;
    add(model,'small','Previsione · '+when(p.at),'muted');
    add(model,'b',p.team+' · '+p.chance+'%');
    add(model,'p','Punteggio atteso '+p.score+'. Quota teorica '+p.fair+'.');
  }
  for(const p of g.picks) {
    const box=add(details,'div','','price');
    add(box,'small',p.market+' · '+p.book+' · '+when(p.at),'muted');
    add(box,'b',p.title+' · '+p.quote);
    add(box,'p',p.why);
  }
}

function selection(p) {
  if (p.market==='Vincente') return nameOf(p.title)+' vincente';
  if (['Primo quarto','Primo tempo'].includes(p.market)) return nameOf(p.title)+' in vantaggio';
  if (!p.target) return short(p.title);
  if (!p.player) return p.target;
  const surname=p.player.split(' ').at(-1);
  return surname+' · '+p.target.replaceAll(' + ',' e ');
}
function leg(box,p,i) {
  const resolved=tone(p.status)!=='wait';
  const row=add(box,'div','','leg '+tone(p.status));
  const mark=add(row,'span',resolved?'':i+1,'mark');
  if (resolved) icon(mark,p.status==='Presa'?'check':'cross');
  const copy=add(row,'div');
  add(copy,'strong',selection(p));
  if (resolved) {
    mark.setAttribute('role','img');
    mark.setAttribute('aria-label',p.status);
    add(copy,'p',p.actual?(p.player?'Risultato · ':p.target?'Le squadre hanno segnato ':'')+p.actual.replaceAll(' + ',' e '):p.status);
  } else {
    const reason=p.status==='Annullata'?(p.actual||p.status):p.sample||p.reason||p.brief;
    add(copy,'p',nba?reason.replace(/(\d)\.(\d)/g,'$1,$2'):reason);
  }
}
function measure(out,label,value,cls='') {
  const col=add(out,'div');
  add(col,'small',label);
  add(col,'strong',value,cls);
}
function ticket(out,g,pick) {
  const box=add(out,'section','','panel ticket');
  const pic=pick.status==='Presa'?2:pick.status==='Persa'?1:0;
  add(box,'div','','panorama pic'+pic);
  const title=pick.status!=='In attesa'||g.score?outcome(pick):
    pick.parts?'Devono riuscire entrambe':pick.market;
  add(box,'h3',title);
  (pick.parts||[pick]).forEach((p,i)=>leg(box,p,i));
  const block=add(box,'div','','price-block');
  const numbers=add(block,'div','','pair');
  measure(numbers,'Quota',pick.quote);
  measure(numbers,pick.source,pick.chance.replace(',0%','%'));
  if (pick.source==='Probabilità implicita') add(block,'p','Dalla quota del bookmaker, margine incluso.');
  if (pick.market==='Giocatore') add(block,'p','Stima indicativa, valida se gioca.');
  const sim=g.simulation;
  if (!sim) return;
  if (sim.pendingCents) {
    add(box,'h4','Con '+compact(sim.unitCents)+' simulati');
    const pair=add(box,'div','','pair net');
    const win=Math.round(sim.unitCents*(Number(pick.quote.replace(',','.'))-1));
    measure(pair,'Se la prendi',euros(win,true),'gain');
    measure(pair,'Se la perdi',euros(-sim.unitCents),'loss');
  } else if (sim.stakedCents) {
    add(box,'h4','Saldo simulato');
    const pair=add(box,'div','','pair net');
    measure(pair,'Puntata',euros(sim.stakedCents));
    measure(pair,'Netto',euros(sim.netCents,true),color(sim.netCents));
  } else add(box,'h4','Nessun effetto sul saldo');
  const notes=add(out,'div','','notes');
  add(notes,'b',pick.book+' · Quota prepartita · '+when(pick.at));
  if (sim.stakedCents) add(notes,'p','Incassato '+euros(sim.returnedCents));
  if (pick.joint) {
    add(notes,'strong','Storico della doppia · '+pick.joint.hits+' su '+pick.joint.n);
    add(notes,'p','Gare del giocatore in cui si sono verificate entrambe le condizioni. Il campione è piccolo.');
  }
  if (pick.parts || g.score) {
    const more=add(notes,'details');
    add(more,'summary','Perché questa scelta');
    for (const p of pick.parts||[pick]) {
      add(more,'b',p.title);
      add(more,'p',p.reason||p.brief);
    }
  }
}
function alternatives(out,g) {
  const others=g.picks.filter((p,i)=>i!==g.ticketIndex);
  if (!others.length) {
    add(out,'p','Nessun’altra scelta registrata per questa partita.','empty');
    return;
  }
  const box=add(out,'section','','panel alternatives');
  const head=add(box,'div','','heading');
  add(head,'h3','Altre previsioni');
  add(head,'span','Quota');
  for (const p of others) {
    const more=add(box,'details');
    const row=add(more,'summary');
    const copy=add(row,'span');
    const title=p.player?capital(p.stat)+' di '+p.player:p.market==='Totale'?'Totale partita':p.market;
    add(copy,'small',title);
    add(copy,'strong',p.market==='Vincente'?nameOf(p.title):p.player?p.target:selection(p).replace(' totali',''));
    if (g.score) add(copy,'small',p.status+(p.actual?' · '+p.actual:''),tone(p.status));
    add(row,'b',p.quote);
    add(more,'p',p.book+' · '+when(p.at)+' · '+p.title);
    add(more,'p',p.brief);
    add(more,'p',p.source+' · '+p.chance);
  }
  const note=add(box,'div','','notice');
  icon(note,'info');
  add(note,'span','Queste scelte non incidono sul saldo simulato.');
}
function drawSheet() {
  const g=activeGame;
  $('#match').textContent=matchName(g);
  $('#when').textContent=g.score?longDay(g.start)+' · Finale '+g.score.join(' – '):kickoff(g)+' a Sydney';
  const tabs=$('#tabs');
  tabs.replaceChildren();
  const labels=nba?[chosen(g)?'Schedina':'Pronostico','Quote','Statistiche']:['Schedina','Altre previsioni'];
  toggle(tabs,labels,Number(other),i=>{
    other=i;
    drawSheet();
    dialog.scrollTop=0;
  });
  const out=$('#detail');
  out.replaceChildren();
  if (nba) return nbaDetails(out,g);
  if (other) alternatives(out,g);
  else if (chosen(g)) ticket(out,g,chosen(g));
  else {
    const box=add(out,'section','','panel unpriced');
    add(box,'h3',pending(g)?'Schedina da preparare':'Nessuna schedina registrata');
    if (!g.score) add(box,'p',deadline(g));
    if (pending(g)) add(box,'p','Qui vedrai la scelta se saranno disponibili quote e dati verificati prima della gara.');
    if (g.prediction) add(box,'p','Previsione prepartita · Fuori schedina');
  }
  if (g.score && g.picks.length) add(out,'p',balance(g.picks),'recap');
  if (g.prediction) forecast(out,g.prediction);
  if (chosen(g) && !pending(g) && !g.score) add(out,'p',deadline(g)+' · Quote prepartita','recap');
  if (g.updated) add(out,'p','Dati aggiornati il '+when(g.updated)+' a Sydney','recap');
  for (const market of ['Primo quarto','Primo tempo','Vincente']) prices(out,g,market);
  analysis(out,g);
  add(out,'p',short(g.home)+' – '+short(g.away)+' · '+when(g.start)+' a Sydney · Simulazione senza denaro','recap');
}
function openSimulation() {
  const {weekly,start,end}=data;
  dialog.classList.add('simulation');
  $('#match').textContent='Simulazione';
  $('#when').textContent=longDay(start)+' – '+longDay(end);
  $('#tabs').hidden=true;
  const out=$('#detail');
  out.replaceChildren();
  add(out,'p',compact(weekly.simulation.unitCents)+' virtuali per schedina. Nessuna puntata reale.','notice');
  summaryPanel(out,weekly,false);
  const rules=add(out,'div','','rules');
  add(rules,'h3','Come si calcola il saldo');
  add(rules,'p','Per ogni partita conta solo la schedina in evidenza. Se è una doppia, devono riuscire entrambe le scelte.');
  add(rules,'p','Dagli incassi, che includono la puntata, sottraiamo le puntate delle schedine concluse. Le altre previsioni e le annullate non incidono sul saldo.');
  const link=button(out,'Apri bilancio','cta',()=>{
    dialog.close();
    go('bilancio');
  });
  icon(link,'next');
  dialog.showModal();
  dialog.scrollTop=0;
}
$('.tag').onclick=openSimulation;
function openGame(g) {
  dialog.classList.remove('simulation');
  $('#tabs').hidden=false;
  activeGame=g;
  other=nba && g.score && !g.prediction?2:0;
  drawSheet();
  dialog.showModal();
  dialog.scrollTop=0;
}
$('.close').onclick=()=>dialog.close();
dialog.onclick=e=>{if(e.target===dialog) dialog.close();};
dialog.onclose=()=>{if (!dialog.open) activeGame=null;};

for (const tab of document.querySelectorAll('nav button')) tab.onclick=()=>go(tab.dataset.page);
function go(route) {
  page=route;
  if (page==='partite') past=data.games.length>0 && data.games.every(g=>g.score);
  if (page==='bilancio') markets=false;
  render();
  window.scrollTo(0,0);
  $('h1').focus({preventScroll:true});
}
function render() {
  document.body.className=page;
  $('h1').textContent=page==='oggi'?'Bordocampo':capital(page);
  for (const b of document.querySelectorAll('nav button')) {
    if (b.dataset.page===page) b.setAttribute('aria-current','page');
    else b.removeAttribute('aria-current');
  }
  main.replaceChildren();
  if (page==='oggi') home();
  if (page==='partite') gamesList();
  if (page==='bilancio') report();
  if (nba && page==='bilancio') nbaTest();
  $('#stamp').textContent=(nba?'NBA · '+data.boxes+' tabellini su '+data.finals+' · ':'')+'Aggiornato il '+when(data.published)+' a Sydney';
  $('nav').hidden=false;
  $('.tag').disabled=false;
}
async function load() {
  const response=await fetch('week.json?v='+Date.now(),{cache:'no-store',credentials:'same-origin'});
  if(!response.ok) throw Error();
  boards=await response.json();
  selectLeague();
  window.addEventListener('hashchange',selectLeague);
  // Only refresh local time labels. Reloading is the sole network refresh.
  let current=today();
  function refresh() {
    if (current!==today()) {
      if (selected===current) selected=today();
      current=today();
    }
    if (dialog.open) {
      dialog.addEventListener('close',render,{once:true});
    } else render();
  }
  window.addEventListener('pageshow',e=>{if(e.persisted) refresh();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) refresh();});
  for(const g of [...boards.games,...(boards.nba?.games||[]),...(boards.nba?.upcoming||[])]) {
    const delay=Date.parse(g.start)-Date.now();
    if(delay>0 && delay<2147483000) setTimeout(refresh,delay+100);
  }
}
function nbaStats(out,g) {
  const box=add(out,'div','','nba-stats');
  const clubs=[g.home,g.away];
  const season=clubs.map(name=>data.clubs?.[name]);
  const fmt=n=>Number.isFinite(n)?n.toLocaleString('it-IT',{maximumFractionDigits:1}):'—';
  const basics=[['Punti','pts'],['Rimbalzi','reb'],['Assist','ast'],['Triple','threes']];
  const extra=[['Tiri dal campo','fgm','fga'],['Da tre','threes','three_pa'],['Liberi','ftm','fta'],
    ['Recuperi','stl'],['Stoppate','blk'],['Palle perse','tov'],['Falli','pf']];
  const teamStats=[['In attacco','oreb'],['In difesa','dreb'],['In area','paint_pts'],
    ['Contropiede','fast_break_pts'],['Dalla panchina','bench_pts'],['Secondi tiri','second_chance_pts'],
    ['Dopo palla persa','points_off_turnovers']];
  function more(parent,title,cls='') {
    const details=add(parent,'details','',cls);
    add(details,'summary',title);
    return details;
  }
  function table(parent,label,headers) {
    const t=add(parent,'table');
    t.setAttribute('aria-label',label);
    const head=add(add(t,'thead'),'tr');
    headers.forEach(text=>add(head,'th',text).scope='col');
    const body=add(t,'tbody');
    return (title,values)=>{
      const row=add(body,'tr');
      add(row,'th',title).scope='row';
      values.forEach(text=>add(row,'td',text));
    };
  }
  function metrics(row,teams,fields) {
    for (const [label,key,attempts] of fields) {
      row(label,teams.map(t=>t?fmt(t[key])+(attempts?' / '+fmt(t[attempts]):''):'—'));
    }
  }
  function roster(parent,name,players,final) {
    const group=add(parent,'section','','panel');
    add(group,'h4',name);
    if (!players?.length) return add(group,'p','Dati individuali non disponibili.');
    add(group,'p',final?'Giocatori entrati · punti, rimbalzi e assist':'Medie per presenza · punti, rimbalzi e assist');
    for (const p of [...players].sort((a,b)=>b.pts-a.pts)) {
      const player=more(group,p.name,'nba-player');
      const line=add(player.firstElementChild,'span', [p.pts,p.reb,p.ast].map(fmt).join(' · '));
      line.setAttribute('aria-label',fmt(p.pts)+' punti, '+fmt(p.reb)+' rimbalzi, '+fmt(p.ast)+' assist');
      const role=final?(p.starter?'Titolare':'Panchina')+(p.position?' · '+p.position:''):
        fmt(p.n)+(p.n===1?' presenza':' presenze');
      const minutes=final && Number.isFinite(p.seconds)?
        Math.floor(p.seconds/60)+':'+String(p.seconds%60).padStart(2,'0'):fmt(p.min);
      add(player,'p',role+' · '+minutes+(final?' min':' min di media'));
      const row=table(player,p.name+' · '+name,['Voce',final?'Gara':'Media']);
      metrics(row,[p],[...basics,...extra,['Plus/minus','plus_minus']]);
      if (!final && p.recent?.length) {
        const recent=p.recent.slice(-10);
        add(player,'p',recent.length===1?'Ultima presenza':
          'Ultime '+recent.length+' presenze, dalla più recente.');
        const log=table(player,'Presenze di '+p.name,['Gara','Punti','Rimb.','Assist','Triple']);
        recent.reverse().forEach((values,i)=>log(String(i+1),values.map(fmt)));
      }
    }
  }
  function sheet(parent,teams,final) {
    if (!teams.some(Boolean)) {
      add(parent,'p',final?'Tabellino in attesa di verifica.':'Medie non disponibili.');
      return;
    }
    const panel=add(parent,'section','','panel');
    add(panel,'h4',final?'Totali della partita':'Medie per gara');
    if (!final) add(panel,'p','Solo tabellini verificati. Le medie individuali escludono chi non è entrato.');
    const labels=['Voce',...clubs];
    const row=table(panel,final?'Tabellino delle squadre':'Confronto stagionale',labels);
    if (!final) row('Gare',teams.map(t=>fmt(t?.n)));
    metrics(row,teams,basics);
    const periods=Math.max(...teams.map(t=>t?.quarters?.length||0));
    for (let i=0;i<periods;i++) {
      row(i<4?(i+1)+'° quarto':'Suppl. '+(i-3),teams.map(t=>fmt(t?.quarters?.[i])));
    }
    const breakdown=more(panel,'Tiri e altre statistiche');
    add(breakdown,'p','Tiri segnati / tentati. Rimbalzi in attacco e in difesa. Altre voci offensive in punti.');
    metrics(table(breakdown,'Altri dati di squadra',labels),teams,[...extra,...teamStats]);
    teams.forEach((team,i)=>roster(parent,clubs[i],team?.players,final));
  }
  if (g.score) {
    add(box,'h3','Tabellino finale');
    sheet(box,g.box||[],true);
    if (season.some(Boolean)) {
      const trends=more(box,'Medie attuali e ultime 10 presenze','panel');
      add(trends,'p','Dati aggiornati a oggi. Possono includere gare successive a questa.');
      sheet(trends,season,false);
    }
    return;
  }
  add(box,'h3','Statistiche di stagione');
  if (Date.parse(g.start)>Date.now()) {
    const note=add(box,'section','','panel nba-injuries');
    add(note,'h4','Disponibilità');
    const reports=data.reports;
    const age=Date.now()-Date.parse(reports?.at);
    if (age>=0 && age<=12*3600000 && reports.teams) {
      add(note,'p','CBS · rilevazione del '+when(reports.at)+' a Sydney. Segnalazioni generali, non convocazioni per questa gara.');
      for (const club of clubs) {
        add(note,'b',club);
        const entries=reports.teams[club]||[];
        if (!entries.length) add(note,'p','Nessuna segnalazione recente. Disponibilità da verificare.');
        for (const r of entries) add(note,'p',r.name+' · '+r.status+' · '+r.date.split('-').reverse().join('/')+' (ET)');
      }
    } else add(note,'p','Nessun bollettino recente. Disponibilità da verificare.');
  }
  sheet(box,season,false);
}

const percent=x=>x.toLocaleString('it-IT',{maximumFractionDigits:1})+'%';
function selectLeague() {
  if (dialog.open) dialog.close();
  nba=location.hash==='#nba' && Boolean(boards.nba);
  data=nba?boards.nba:boards;
  selected=undefined;
  const selector=$('#leagues');
  selector.hidden=!boards.nba;
  selector.replaceChildren();
  toggle(selector,['NBL · Australia','NBA · USA'],Number(nba),i=>{
    history.replaceState(null,'',i?'#nba':'#nbl');
    selectLeague();
  });
  document.title='Bordocampo · '+(nba?'NBA':'NBL Australia');
  go(page);
}
function nbaTest() {
  const t=data.test;
  if (!t?.n) return;
  const box=add(main,'section','','panel nba-test');
  add(box,'h2','Come va il modello NBA');
  add(box,'p','Verifica storica · stagione '+data.season+'–'+String(data.season+1).slice(-2));
  add(box,'strong',percent(100*t.model.accuracy),'chip');
  add(box,'b',t.model.correct+' vincenti su '+t.n+' partite');
  add(box,'p','Scegliendo sempre la squadra di casa avremmo preso il '+percent(100*t.home.accuracy)+'.');
  const more=add(box,'details');
  add(more,'summary','Come leggere questi numeri');
  add(more,'p','Per ogni partita usiamo solo i risultati dei giorni precedenti negli Stati Uniti. Escludiamo '+t.skipped+' gare con meno di 5 precedenti per squadra.');
  add(more,'p','Errore medio sul totale '+t.model.mae_total.toFixed(1).replace('.',',')+' punti. Scarto medio di calibrazione '+percent(100*t.model.ece)+'. Le probabilità sono indicative.');
  add(more,'p','Il test storico non entra nel saldo delle schedine. Le assenze sono informative e non modificano le stime.');
}
function nbaDetails(out,g) {
  if (other===2) return nbaStats(out,g);
  const pred=g.prediction;
  if (!other && chosen(g)) {
    const pick=chosen(g);
    ticket(out,g,pick);
    const quoted=Number(pick.quote.replace(',','.'));
    const fair=Number(pred.fair.replace(',','.'));
    const note=quoted<fair?' La quota offerta è più bassa della stima.':'';
    add(out,'p','Quota teorica '+pred.fair+'.'+note+' La simulazione segue la squadra più probabile.','notice');
  }
  else if (!other && pred) {
    const box=add(out,'section','','panel nba-test');
    add(box,'small','Vincente del modello');
    add(box,'h3',pred.team+' · '+percent(pred.chance));
    add(box,'p','Punteggio atteso '+pred.score+' · Quota teorica '+pred.fair);
    [g.home,g.away].forEach((team,i)=>{
      const row=add(box,'div','','line');
      add(row,'b',team);
      add(row,'strong',g.teams[i].last5+' su 5');
    });
    add(box,'small','Vittorie nelle ultime cinque partite. Il modello considera anche avversari, attacco, difesa e fattore campo.');
    add(out,'p',g.preview?'Stima provvisoria. La schedina richiede una quota verificata nelle 24 ore prima della gara.':'Previsione senza schedina. Nessun importo simulato.','notice');
  } else if (other && pred) {
    const box=add(out,'section','','panel nba-test');
    add(box,'h3','Chi vince?');
    add(box,'p','Punteggio atteso '+pred.score+' · Totale '+g.expected.reduce((a,b)=>a+Math.round(b*10)/10,0).toLocaleString('it-IT',{maximumFractionDigits:1}));
    [g.home,g.away].forEach((team,i)=>{
      const pct=pred.team===team?pred.chance:100-pred.chance;
      const stats=g.teams[i];
      const row=add(box,'div','','line');
      add(row,'b',team);
      add(row,'strong',percent(pct));
      add(box,'p','Quota teorica '+(100/pct).toFixed(2).replace('.',',')+' · '+stats.wins+' vittorie su '+stats.n+' · '+stats.last5+' nelle ultime 5');
      add(box,'small',stats.scored.toFixed(1).replace('.',',')+' segnati · '+stats.allowed.toFixed(1).replace('.',',')+' subiti per gara');
    });
    add(box,'p','Stime da attacco, difesa, avversari e fattore campo. Le segnalazioni sulle assenze restano separate.');
    add(out,'p',g.prices.length?'Quote rilevate prima della gara':'Nessuna quota verificata per questa partita.','recap');
    for (const market of ['Vincente','Totale','Handicap']) prices(out,g,market);
  } else add(out,'p',g.score?'Nessun pronostico registrato prima di questa gara.':deadline(g),'notice');
  if (pred) add(out,'p','Stima del '+when(pred.at)+' a Sydney · '+(g.preview?'Provvisoria':pred.status),'recap');
  add(out,'p',g.home+' – '+g.away+' · '+when(g.start)+' a Sydney · Simulazione senza denaro','recap');
}

load().catch(()=>{
  main.replaceChildren();
  add(main,'p','Impossibile aprire le partite. Controlla la connessione e ricarica la pagina.','empty');
});
