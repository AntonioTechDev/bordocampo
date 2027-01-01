'use strict';
const $ = selector => document.querySelector(selector);
const dialog = $('dialog');
const format = (stamp, options) => new Date(stamp).toLocaleString('it-IT', {timeZone:'Australia/Sydney', ...options});
const time = stamp => format(stamp,{hour:'2-digit',minute:'2-digit'});
const day = stamp => format(stamp,{day:'numeric',month:'short'});
const when = stamp => day(stamp)+' · '+time(stamp);
const short = team => team.replace('South East Melbourne Phoenix','SE Melbourne Phoenix');
const state = {postponed:'Rinviata',cancelled:'Annullata',unconfirmed:'In attesa di conferma',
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
function simulation(parent,sim,tickets) {
  const box=add(parent,'div','','simulation');
  const unit=euros(sim.unitCents);
  add(box,'div','Simulazione · '+unit+' per schedina','sim-label');
  const row=add(box,'div','','sim-row');
  const settled=tickets.won+tickets.lost;
  add(row,'span','Saldo netto · '+settled+(settled===1?' conclusa':' concluse'));
  add(row,'b',euros(sim.netCents,true),sim.netCents>0?'gain':sim.netCents<0?'loss':'');
  add(box,'div','Puntato '+euros(sim.stakedCents)+' · Incassato '+euros(sim.returnedCents));
  if (sim.pendingCents) add(box,'div',euros(sim.pendingCents)+' in attesa, esclusi dal saldo.','sim-pending');
}
function weekly(summary) {
  const panel=$('#weekly');
  const expanded=panel.querySelector('details')?.open ?? true;
  panel.replaceChildren();
  if (!summary) return;
  const total=summary.all;
  const top=add(panel,'div','','weekly-top');
  const heading=add(top,'div','','weekly-heading');
  add(heading,'h2','Bilancio della settimana');
  add(heading,'span',total.pending+' in attesa');
  const metrics=add(top,'div','','metrics');
  for (const [label,value] of [['Prese',total.won],['Perse',total.lost],['Successo',rate(total)]]) {
    const stat=add(metrics,'div');
    add(stat,'b',value);
    add(stat,'span',label);
  }
  if (!Object.keys(summary.markets).length) {
    add(panel,'p','Le giocate compariranno dopo la prima scelta prepartita.','fine');
    return;
  }
  if (summary.simulation) simulation(top,summary.simulation,summary.tickets);
  const details=add(panel,'details');
  details.open=expanded;
  add(details,'summary','Per tipo di giocata');
  const table=add(details,'table','','records');
  table.setAttribute('aria-label','Risultati per tipo di giocata');
  const tr=table.createTHead().insertRow();
  for (const label of ['Giocata','Prese','Perse','Attesa','%']) add(tr,'th',label);
  function record(body,label,stats) {
    const row=body.insertRow();
    const name=add(row,'th',label);
    name.scope='row';
    if (stats.void) add(name,'small',stats.void+(stats.void===1?' annullata':' annullate'));
    for (const value of [stats.won,stats.lost,stats.pending,rate(stats)]) add(row,'td',value);
  }
  const body=table.createTBody();
  for(const [label,stats] of Object.entries(summary.markets)) record(body,label,stats);
  record(table.createTFoot(),'Mie schedine',summary.tickets);
  const voids=total.void?' '+total.void+(total.void===1?' annullata.':' annullate.'):'';
  add(details,'p','Successo sulle sole giocate concluse.'+voids+
    ' Ogni doppia vale una giocata. Le mie schedine sono già incluse nei totali.','fine');
}
function ticket(out,g,pick) {
  const box=add(out,'section','','ticket');
  const head=add(box,'div','','ticket-head');
  const name=add(head,'div');
  add(name,'span',pick.market+' · '+pick.book);
  add(name,'small','Quota prepartita · '+when(pick.at));
  add(head,'b',pick.quote);
  if (pick.chance) {
    const estimate=add(box,'div','','estimate');
    const info=add(estimate,'div');
    add(info,'b',pick.source);
    if (pick.source==='Probabilità implicita') {
      add(info,'small',pick.parts?'Dalla quota della doppia, margine del bookmaker incluso.':
        'Dalla quota del parziale, margine del bookmaker incluso.');
    } else if (pick.market==='Giocatore') {
      add(info,'small','Stima indicativa, valida se gioca.');
    }
    add(estimate,'strong',pick.chance);
  }
  add(box,'div','Perché questa scelta','eyebrow rationale');
  const legs=add(box,'ol');
  for(const part of pick.parts || [pick]) {
    const line=add(legs,'li');
    add(line,'strong',short(part.title));
    if (g.score) add(line,'div',part.status+(part.actual?' · '+part.actual:''),'result '+tone(part.status));
    add(line,'p',part.reason || part.brief);
  }
  if (pick.joint) {
    const sample=add(box,'div','','sample');
    add(sample,'b','Storico della doppia · '+pick.joint.hits+' su '+pick.joint.n);
    add(sample,'small','Gare del giocatore in cui si sono verificate entrambe le condizioni. Il campione è piccolo.');
  }
  if (g.simulation) {
    const sim=g.simulation;
    const foot=add(box,'div','','ticket-foot '+tone(pick.status));
    const unit=euros(sim.unitCents);
    if (sim.stakedCents) {
      add(foot,'b','Schedina '+pick.status.toLowerCase()+' · Netto '+euros(sim.netCents,true));
      add(foot,'div','Simulazione · '+unit+' puntati · '+euros(sim.returnedCents)+' incassati');
    } else if (sim.pendingCents) {
      add(foot,'b','Simulazione · '+unit+' in attesa');
      if (pick.parts) add(foot,'div','Per vincere devono verificarsi entrambe.');
    } else {
      add(foot,'b','Schedina annullata · Nessun effetto sul saldo');
    }
  } else if (g.score) {
    add(box,'div','Schedina · '+pick.status,'ticket-foot '+tone(pick.status));
  } else if (pick.parts) {
    add(box,'div','Per vincere devono verificarsi entrambe.','ticket-foot');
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
function pickTable(out,g) {
  const others=g.picks.filter((p,i)=>i!==g.ticketIndex);
  if (!others.length) return;
  add(out,'h4','Altre giocate della prova');
  const table=add(out,'table');
  const tr=table.createTHead().insertRow();
  add(tr,'th','Scelta e motivo'); add(tr,'th','Quota');
  const body=table.createTBody();
  for(const p of others) {
    const row=body.insertRow();
    const name=row.insertCell();
    const tag=add(name,'span',p.market,'eyebrow');
    if (p.market==='Vincente') {
      row.className=g.score?'lead '+tone(p.status):'lead';
      tag.prepend($('#star').content.cloneNode(true));
    }
    add(name,'strong',short(p.label),p.label.length>24?'compact':'');
    if (g.score) {
      const result=add(name,'div','','result '+tone(p.status));
      add(result,'b',p.status);
      if (p.actual) add(result,'span',p.actual);
    }
    add(name,'small',p.brief);
    const price=row.insertCell();
    add(price,'b',p.quote);
    add(price,'small',p.book);
  }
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
  if (!g.picks.length && (!g.prediction || g.score)) return;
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
function openGame(g,art) {
  $('.head').className='head '+art;
  const match=$('#match');
  match.replaceChildren();
  add(match,'span',short(g.home));add(match,'span',short(g.away));
  const whenNode=$('#when');
  whenNode.textContent=when(g.start)+' a Sydney';
  if (g.score) {
    whenNode.textContent+='\nRisultato ufficiale';
  } else if (g.updated) {
    const date=day(g.updated)===day(g.start)?'':'il '+day(g.updated)+' ';
    whenNode.textContent+='\nDati aggiornati '+date+'alle '+time(g.updated);
  }
  const out=$('#detail');
  out.replaceChildren();
  const chosen=g.picks[g.ticketIndex];
  const future=['scheduled','pregame'].includes(g.state) && Date.parse(g.start)>Date.now();
  if (g.picks.length) {
    add(out,'h3',g.score?'Finale · '+g.score.join(' – '):future?'La mia schedina':'Schedina prepartita');
    add(out,'p',g.score?balance(g.picks):'Simulazione senza denaro','muted');
    if (chosen) ticket(out,g,chosen);
    pickTable(out,g);
    if (g.score && g.prediction) forecast(out,g.prediction);
    if (g.score) add(out,'p','Simulazione senza denaro · Quote prepartita','muted note');
  } else if (g.score && g.prediction) {
    add(out,'h3','Finale · '+g.score.join(' – '));
    add(out,'p','Previsione prepartita · Fuori schedina','muted');
    forecast(out,g.prediction);
    add(out,'p','Simulazione senza denaro','muted note');
  } else {
    add(out,'h3',future?'Schedina in attesa':'Nessuna schedina registrata');
    add(out,'p',deadline(g),'muted');
    if (future) add(out,'p','Qui vedrai la scelta se saranno disponibili quote e dati verificati prima della gara.','muted note');
  }
  prices(out,g,'Primo quarto');
  prices(out,g,'Primo tempo');
  prices(out,g,'Vincente');
  analysis(out,g);
  if (!g.score && g.picks.length && (!['scheduled','pregame'].includes(g.state) || Date.parse(g.start)<=Date.now())) {
    add(out,'p',deadline(g)+' · Quote prepartita','muted status');
  }
  dialog.showModal();
  dialog.scrollTop=0;
}
function render(data) {
  const list=$('#list');
  list.replaceChildren();
  $('#week').textContent=day(data.start)+' – '+day(data.end);
  const n=data.games.length;
  $('#count').textContent=n+(n===1?' partita':' partite')+' · Orari di Sydney';
  $('#stamp').replaceChildren($('#clock').content.cloneNode(true),
    'Aggiornato il '+day(data.published)+' alle '+time(data.published));
  $('#lock').hidden=true;
  weekly(data.weekly);
  if (!data.games.length) add(list,'p','Nessuna partita in calendario per questa settimana.');
  cards(list,data.games);
  if (data.recent?.length) {
    const recent=add(list,'section','','recent');
    add(recent,'h2','Risultati recenti');
    cards(recent,data.recent);
  }
}
function cards(list,games) {
  let grid,last;
  games.forEach((g,i)=>{
    const date=format(g.start,{weekday:'long',day:'numeric',month:'long'});
    if (date!==last) {
      add(list,'h2',date[0].toUpperCase()+date.slice(1),'day');
      grid=add(list,'div','','grid');
      last=date;
    }
    const card=add(grid,'button','','card');
    card.setAttribute('aria-haspopup','dialog');
    const art=add(card,'span','','art i'+(i%4));
    const pending=['scheduled','pregame'].includes(g.state);
    const badge=add(art,'span',time(g.start),'time');
    if (g.score || g.picks.length && (!pending || Date.parse(g.start)<=Date.now())) {
      add(badge,'small',deadline(g));
    }
    const teams=add(card,'span','','teams');
    const names=add(teams,'span','','names');
    add(names,'span',short(g.home));add(names,'span',short(g.away));
    add(teams,'span','','arrow').setAttribute('aria-hidden','true');
    const top=g.picks[0];
    if (top && top.market==='Vincente') {
      const result=g.score?top.status:'Vincente';
      const strip=add(card,'span','',g.score?'pick '+tone(result):'pick');
      if (result==='Vincente' || result==='Presa') strip.append($('#star').content.cloneNode(true));
      add(strip,'span',result+' · '+short(top.title));
      add(strip,'b',top.quote);
    } else if (g.score && g.prediction) {
      const p=g.prediction;
      const label=p.team==='Equilibrio'?'Equilibrio':short(p.team)+' · '+p.status;
      add(card,'span','Modello · '+label,'pick '+tone(p.status));
    } else if (pending && g.prediction && Date.parse(g.start)>Date.now()) {
      add(card,'span','Stima · '+short(g.prediction.team)+' '+g.prediction.chance+'%','pick');
    } else add(card,'span',deadline(g),'pick wait');
    const chosen=g.picks[g.ticketIndex];
    if (chosen && chosen!==top) {
      const slip=add(card,'span','','slip');
      const info=add(slip,'span');
      const label=chosen.market==='Doppia'?'La mia doppia':'Singola · '+chosen.market;
      add(info,'span',g.score?chosen.market+' · '+chosen.status:label,'eyebrow');
      const period=chosen.market==='Primo quarto' || chosen.market==='Primo tempo';
      for (const leg of chosen.parts || [chosen]) {
        add(info,'span',(period?'Avanti · ':'')+short(leg.title),'leg');
      }
      const quote=add(slip,'span','','slip-price');
      add(quote,'b',chosen.quote);
      add(quote,'span',chosen.book);
    }
    if (chosen?.chance) {
      const rate=add(card,'span','','slip-rate');
      add(rate,'span',chosen.source);
      add(rate,'b',chosen.chance);
    }
    if (g.simulation?.stakedCents && chosen) {
      const net=add(card,'span','','slip-rate '+tone(chosen.status));
      add(net,'span','Netto simulato');
      add(net,'b',euros(g.simulation.netCents,true));
    }
    if (g.score && top) add(card,'span',balance(g.picks),'recap');
    card.addEventListener('click',()=>openGame(g,'i'+(i%4)));
  });
}
$('.close').onclick=()=>dialog.close();
dialog.onclick=e=>{if(e.target===dialog) dialog.close();};
async function load() {
  const response=await fetch('week.json?v='+Date.now(),{cache:'no-store',credentials:'same-origin'});
  if(!response.ok) throw Error();
  const data=await response.json();
  render(data);
  // Rerender local labels only. The next reload retrieves a new snapshot.
  window.addEventListener('pageshow',e=>{if(e.persisted) render(data);});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) render(data);});
  for(const g of data.games) {
    const delay=Date.parse(g.start)-Date.now();
    if(delay>0 && delay<2147483000) setTimeout(()=>render(data),delay+100);
  }
}
load().catch(()=>{$('#lock').textContent='Impossibile aprire le partite. Controlla la connessione e ricarica la pagina.';});
