'use strict';
const $ = selector => document.querySelector(selector);
const dialog = $('dialog');
const format = (stamp, options) => new Date(stamp).toLocaleString('it-IT', {timeZone:'Australia/Sydney', ...options});
const time = stamp => format(stamp,{hour:'2-digit',minute:'2-digit'});
const day = stamp => format(stamp,{day:'numeric',month:'short'});
const when = stamp => day(stamp)+' · '+time(stamp);
const state = {time_unknown:'Orario da confermare',postponed:'Rinviata',cancelled:'Annullata',unconfirmed:'In attesa di conferma',
  invalid_score:'Risultato da verificare',teams_unknown:'Squadre da confermare'};
function add(parent,tag,text='',cls='') {
  const node=document.createElement(tag);
  node.className=cls;
  node.textContent=text;
  parent.append(node);
  return node;
}
function tone(status) {
  return status==='Presa'?'hit':status==='Persa'?'miss':'wait';
}
function euros(cents,signed=false) {
  return (cents/100).toLocaleString('it-IT',{style:'currency',currency:'EUR',
    signDisplay:signed?'exceptZero':'auto'});
}

// Dates without an offset in the weekly manifest are Sydney calendar days.
const sydneyDate = new Intl.DateTimeFormat('sv-SE',{timeZone:'Australia/Sydney'});
const dateKey = stamp => sydneyDate.format(new Date(stamp));
const today = () => dateKey(Date.now());
const longDay = stamp => format(stamp,{day:'numeric',month:'long'});
const capital = s => s[0].toUpperCase()+s.slice(1);
const compact = cents => euros(cents).replace(',00','');
const color = value => value>0?'gain':value<0?'loss':'';
const main = $('main');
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
function prices(out,offers,market) {
  const rows=offers.filter(p=>p.market===market);
  if (!rows.length) return;
  const details=add(out,'details','',market==='Vincente'?'more':'');
  const label=add(details,'summary',market);
  add(label,'small',rows.length+(rows.length===1?' quota':' quote'));
  for (const p of rows) {
    const box=add(details,'div','','price');
    add(box,'small',[p.book,p.at&&when(p.at)].filter(Boolean).join(' · '));
    add(box,'p',p.text);
  }
}
const percent=x=>x.toLocaleString('it-IT',{maximumFractionDigits:1})+'%';
const competitions={nbl:'NBL Australia',nba:'NBA',seriea:'Serie A',epl:'Premier League',liga:'La Liga',bundesliga:'Bundesliga',ligue1:'Ligue 1'};
const tournament=key=>key==='nbl'?boards:key==='nba'?boards.nba:boards.football?.[key];
const nextDay=(dayKey,step)=>new Date(Date.parse(dayKey)+step*86400000).toISOString().slice(0,10);
let boards, page='top', dayOffset=0, past=false, activeGame, data, other=0, filter='';
function navigate(target) {
  if (location.hash==='#'+target) selectRoute();
  else location.hash=target;
}
function selectRoute() {
  if (dialog.open) dialog.close();
  const route=location.hash.slice(1);
  filter=Object.hasOwn(competitions,route)?route:'';
  page=filter||['partite','campionati'].includes(route)?'partite':route==='esiti'?'esiti':'top';
  dayOffset=defaultDay();
  past=false;
  render();
  window.scrollTo(0,0);
  $('h1').focus({preventScroll:true});
}
function render() {
  document.body.className=page;
  const title={top:'Top 10',partite:'Partite',esiti:'Bilancio'}[page];
  $('h1').textContent=title;
  document.title='Bordocampo · '+title;
  const bar=$('nav');
  bar.replaceChildren();
  for (const [key,symbol,label] of [['top','star','Top 10'],['partite','calendar','Partite'],['esiti','chart','Bilancio']]) {
    const b=button(bar,'','',()=>navigate(key));
    b.dataset.page=key;
    icon(b,symbol);
    add(b,'span',label);
    if(key===page) b.setAttribute('aria-current','page');
  }
  bar.hidden=false;
  main.replaceChildren();
  if (page==='top') dailyHome();
  if (page==='partite') calendar();
  if (page==='esiti') dailyBalance();
  $('#stamp').textContent=boards.published?'Aggiornato il '+when(boards.published)+' a Sydney':'Orari di Sydney';
  $('.tag').disabled=false;
}
$('.tag').onclick=dailyInfo;
$('.logo').onclick=()=>navigate('top');
$('.close').onclick=()=>dialog.close();
dialog.onclick=e=>{if(e.target===dialog) dialog.close();};

function fixtures(code) {
  const league=tournament(code);
  const games=[...(league?.recent||[]),...(league?.games||[]),...(league?.upcoming||[])];
  return games.filter(g=>Number.isFinite(Date.parse(g?.start))).map(g=>({...g,league:code}));
}
function calendar() {
  const select=add(main,'select');
  select.id='league-filter';
  select.setAttribute('aria-label','Filtra per campionato');
  add(select,'option','Tutti i campionati').value='';
  for (const [code,name] of Object.entries(competitions)) add(select,'option',name).value=code;
  select.value=filter;
  select.onchange=()=>navigate(select.value||'partite');
  const games=(filter?[filter]:Object.keys(competitions)).flatMap(fixtures)
    .sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
  const future=games.filter(g=>!g.score);
  const finished=games.filter(g=>g.score).reverse();
  toggle(add(main,'div','','switch day-choice'),['In arrivo '+future.length,'Concluse '+finished.length],
    Number(past),i=>{past=!!i;render();});
  const list=past?finished:future;
  if (!list.length) add(main,'p',past?'Nessun risultato disponibile.':'Nessuna partita in arrivo.','empty');
  let key;
  for (const g of list) {
    if (dateKey(g.start)!==key) {
      key=dateKey(g.start);
      add(main,'h2',capital(format(g.start,{weekday:'long',day:'numeric',month:'short'}))+' · Sydney','date');
    }
    const b=button(main,'','panel fixture',()=>openGame(g));
    b.dataset.league=g.league;
    b.setAttribute('aria-haspopup','dialog');
    add(b,'b',g.score?g.score.join(' – '):time(g.start));
    const text=add(b,'span');
    add(text,'small',competitions[g.league]+' · '+(g.score?'Finale':state[g.state]||
      (Date.parse(g.start)<=Date.now()?'Risultato in attesa':'In programma')));
    add(text,'strong',g.home+' – '+g.away);
    icon(b,'arrow');
  }
}
function selectedPick(g) {
  return trialRows(boards.daily?.[dateKey(g.start)],trialRules()).find(p=>
    p.league===g.league&&p.home===g.home&&p.away===g.away&&Date.parse(p.start)===Date.parse(g.start));
}
function originalMarket(p) {
  if(p.market==='Entrambe segnano') return 'Entrambe segnano · '+(p.title===p.market?'Sì':'No');
  if(p.market==='1X2') return 'Esito finale · '+(p.title===p.home?'1':p.title===p.away?'2':'X');
  return p.market+(p.title&&p.title!==p.market?' · '+p.title:'');
}
function openGame(g) {
  data=tournament(g.league);
  activeGame=g;
  other=!selectedPick(g)&&g.score&&!g.prediction&&!g.model&&g.league!=='nbl'?2:0;
  dialog.classList.remove('simulation');
  $('#tabs').hidden=false;
  $('#match').textContent=g.home+' – '+g.away;
  $('#when').textContent=competitions[g.league]+' · '+(g.score?day(g.start)+' · Finale '+g.score.join(' – '):when(g.start)+' a Sydney');
  drawSheet();
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop=0;
  $('#match').focus({preventScroll:true});
}
function drawSheet() {
  const g=activeGame;
  const tabs=$('#tabs');
  tabs.replaceChildren();
  toggle(tabs,['Pronostico','Quote','Statistiche'],other,i=>{
    other=i;
    drawSheet();
    dialog.scrollTop=0;
  });
  const out=$('#detail');
  out.replaceChildren();
  if (other===0) {
    const pick=selectedPick(g);
    if (pick) {
      const current=add(out,'section','','selected-pick');
      add(current,'b','Singola Top 10 · '+pick.status);
      add(current,'h3',actionTitle(pick));
      add(current,'small',originalMarket(pick));
      add(current,'p','Quota '+numQuote(pick.price)+' · Stima '+percent(100*pick.probability)+' · '+(pick.book||''));
      if (pick.reason) add(current,'p',pick.reason.replace(/(\d)\.(\d)/g,'$1,$2'));
      calibratedDetail(current,pick);
    } else {
      const missed=observations(boards.daily?.[dateKey(g.start)]).find(p=>p.league===g.league&&p.home===g.home&&p.away===g.away&&Date.parse(p.start)===Date.parse(g.start));
      if(missed) {
        const card=add(out,'section','','selected-pick');
        add(card,'b','Esclusa dalla simulazione');
        add(card,'h3',actionTitle(missed));
        add(card,'small','Quota '+numQuote(missed.price)+' · '+missed.book+' · '+when(missed.at));
        calibratedDetail(card,missed);
      } else add(out,'p','Questa partita non è nella Top 10.','selection-note');
    }
  }
  if (!['nba','nbl'].includes(g.league)) return footballDetails(out,g);
  if (other===2&&g.league==='nba') return nbaStats(out,g);
  if (other===1) {
    const offers=[...(g.prices||[])];
    const selected=selectedPick(g);
    if (selected) {
      const note=add(out,'section','','selected-pick');
      add(note,'b','Singola Top 10 · '+selected.market);
      add(note,'h3',selected.title+' · '+numQuote(selected.price));
      add(note,'small',[selected.book,selected.at&&when(selected.at)].filter(Boolean).join(' · '));
    }
    for (const p of g.candidates||[]) {
      if (!Number.isFinite(p.price)) continue;
      const price=numQuote(p.price);
      if (selected&&selected.market===p.market&&selected.book===p.book&&selected.title===p.title&&selected.price===p.price) continue;
      if (offers.some(q=>q.market===p.market&&q.book===p.book&&q.text?.includes(price)&&
          (q.text.includes(p.title)||q.line===p.line&&p.line!=null))) continue;
      offers.push({...p,text:p.title+' · '+price});
    }
    for(const market of new Set(offers.map(p=>p.market))) prices(out,offers,market);
    if (!out.childElementCount) add(out,'p','Nessuna quota disponibile.','empty');
    return;
  }
  const prediction=g.prediction;
  if (other===2) {
    for (const pick of (g.picks||[]).filter(p=>p.market!=='Doppia')) {
      const row=add(out,'div','','price');
      add(row,'b',pick.market+' · '+pick.title);
      add(row,'p',pick.why||pick.reason||pick.brief);
      if (pick.actual) add(row,'small','Risultato · '+pick.actual);
      add(row,'small',[pick.book,pick.quote&&'Quota '+pick.quote,pick.at&&when(pick.at)].filter(Boolean).join(' · '));
    }
    if(!out.childElementCount) add(out,'p','Statistiche non disponibili per questa partita.','empty');
    return;
  }
  const offer=g.candidates?.find(p=>p.market==='Vincente'&&(!prediction||p.title===prediction.team));
  if (!prediction&&!offer) return add(out,'p','Nessuna stima disponibile sulla vincente.','empty');
  const box=add(out,'section','','panel prediction');
  add(box,'small',boards.trial?.policy?'Stima sportiva prima della correzione':'Vincente del modello');
  add(box,'h3',prediction?prediction.team+' · '+percent(prediction.chance):offer.title+' · '+percent(offer.probability*100));
  if (prediction?.score) add(box,'p','Punteggio atteso '+prediction.score);
  if (prediction?.at) add(box,'small','Stima del '+when(prediction.at)+' a Sydney');
  if (g.teams?.length) {
    add(box,'p','Vittorie nelle ultime cinque gare prima della partita');
    g.teams.forEach((team,i)=>{
      const row=add(box,'div','','line');
      add(row,'b',i?g.away:g.home);
      add(row,'strong',team.last5+' su 5');
    });
  }
  if (offer?.reason) add(box,'p',offer.reason);
}
async function load() {
  const response=await fetch('week.json?v='+Date.now(),{cache:'no-store',credentials:'same-origin'});
  if(!response.ok) throw Error();
  boards=await response.json();
  selectRoute();
  window.addEventListener('hashchange',selectRoute);
  // Only refresh local time labels. Reloading is the sole network refresh.
  let current=today();
  function refresh() {
    if (current!==today()) dayOffset=defaultDay();
    current=today();
    if (dialog.open) {
      dialog.addEventListener('close',render,{once:true});
    } else render();
  }
  setInterval(()=>{if(current!==today()) refresh();},60000);
  window.addEventListener('pageshow',e=>{if(e.persisted) refresh();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) refresh();});
  for(const g of [...(boards.games||[]),...(boards.nba?.games||[]),...(boards.nba?.upcoming||[]),...Object.values(boards.football||{}).flatMap(l=>l?.games||[])]) {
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

function infoSheet(title,subtitle) {
  dialog.classList.add('simulation');
  $('#match').textContent=title;
  $('#when').textContent=subtitle;
  $('#tabs').hidden=true;
  const out=$('#detail');
  out.replaceChildren();
  dialog.showModal();
  dialog.scrollTop=0;
  return out;
}
const numQuote=v=>v.toFixed(2).replace('.',',');
function trialRules() {
  const t=boards.trial||{};
  return {
    policy:t.policy, start:t.start||'2027-01-01',end:t.end||'2027-01-30',stake:Math.round((t.stake||10)*100),
    probability:t.probability??0.525,main:t.tiers?.main??1.95,extra:t.tiers?.extra??1.80
  };
}
function trialPeriod(t) {
  return day(t.start)+' – '+longDay(t.end)+' '+t.end.slice(0,4);
}
function dailyInfo() {
  const t=trialRules();
  const out=infoSheet('Come funziona la Top 10',trialPeriod(t)+' · Sydney');
  const rules=add(out,'div','','rules trial-rules');
  add(rules,'h3','Una singola per partita');
  if(t.policy) {
    add(rules,'p','Dal '+day(t.policy.start)+' selezioniamo fino a 10 singole tra NBA, NBL e calcio. Nel basket valutiamo la vincente, supplementari inclusi. Nel calcio valutiamo se ci saranno almeno 3 gol o al massimo 2 nei 90 minuti e recupero.');
    add(rules,'h3','Quando entra una scelta?');
    add(rules,'p','Servono una quota da '+numQuote(t.policy.price)+' e una probabilità ricalibrata di almeno il '+percent(100*t.policy.probability)+'. La stima deve anche raggiungere il punto di pareggio della quota, prima dei costi.');
    add(rules,'p','A quota 1,60 occorre il 62,5% per andare in pari. Ordiniamo le scelte per probabilità × quota e poi per probabilità. Usiamo i valori prima di arrotondarli. La lista può cambiare fino al via.');
  } else {
    add(rules,'p','Al massimo 10 scelte al giorno tra calcio e basket. Servono una quota prepartita verificata di almeno '+numQuote(t.extra)+' e una probabilità stimata di almeno il '+percent(100*t.probability)+'.');
    add(rules,'p','Hanno la precedenza le quote da '+numQuote(t.main)+' in su. Poi contano la probabilità stimata e, a parità di stima, la quota. Prima del via la lista può cambiare.');
  }
  add(rules,'h3','Un unico bilancio');
  add(rules,'p',compact(t.stake)+' virtuali per singola per 30 giorni. Gli incassi includono la puntata. Dal totale incassato sottraiamo le puntate delle singole concluse. Le annullate e le scelte in attesa sono escluse.');
  add(rules,'p','Il ROI misura il saldo netto in percentuale sul puntato. Le scelte di domani sono in anteprima.');
  const more=add(rules,'details','','trial-more');
  add(more,'summary','Come stimiamo le probabilità');
  add(more,'p','Nel calcio il modello di Poisson considera gol fatti e subiti, avversario e fattore campo. Nel basket contano attacco, difesa, avversari e campo. Le stime possono sbagliare.');
  if(t.policy) add(more,'p','Combinando i dati sportivi con la quota, il modello corregge la stima per campionato e mercato. Coefficienti fissi, versione '+t.policy.version+'. I test storici non dimostrano un profitto stabile.');
  const link=button(out,'Apri bilancio','cta',()=>{dialog.close();navigate('esiti');});
  icon(link,'next');
}
function trialRows(slate,t) {
  // The published order includes the priority rule and any locked selections.
  const seen=new Set(),rows=[];
  for(const p of Array.isArray(slate?.rows)?slate.rows:[]) {
    const policy=p?.version&&p.version===t.policy?.version?t.policy:null;
    if (!Number.isFinite(p?.price)||p.price<(policy?.price??t.extra)||!Number.isFinite(p.probability)||
        p.probability<(policy?.probability??t.probability)||p.probability>1) continue;
    const id=[p.league,p.home,p.away,p.start].join('|');
    if(seen.has(id)) continue;
    seen.add(id);
    rows.push({...p,status:p.status||'In attesa',market:p.market||'Altro'});
    if (rows.length===10) break;
  }
  return rows;
}
function actionTitle(p) {
  const text=p.title||p.market;
  if (text==='Pareggio'||text==='X') return 'Pareggio';
  if (text===p.home||text===p.away) return 'Vince '+text;
  if (p.market==='1X2'&&['1','2'].includes(text)) return 'Vince '+(text==='1'?p.home:p.away);
  const player=/^(.+?) · (Over|Under) (\d+)[.,]5 (.+)$/i.exec(text);
  if (player) {
    const over=player[2].toLowerCase()==='over';
    return player[1]+' · '+(over?'Almeno ':'Al massimo ')+(Number(player[3])+Number(over))+' '+player[4];
  }
  const handicap=/^(.+) ([-+])(\d+)[.,]5$/.exec(text);
  if(p.market==='Handicap'&&handicap) {
    const limit=Number(handicap[3]);
    const team=handicap[1];
    if(!limit) return 'Vince '+team;
    return handicap[2]==='+'?team+' vince o perde al massimo di '+limit+(limit===1?' punto':' punti'):
      team+' vince di almeno '+(limit+1)+' punti';
  }
  const total=/^(Over|Under|Sopra|Sotto) (\d+)[.,]5 (gol|punti)(?: totali)?$/i.exec(text);
  if (total) {
    const over=['over','sopra'].includes(total[1].toLowerCase());
    return (over?'Almeno ':'Al massimo ')+(Number(total[2])+Number(over))+' '+total[3]+' in totale';
  }
  return text;
}
function selectionRow(parent,p,index,key) {
  const t=trialRules();
  const inPeriod=key>=t.start && key<=t.end;
  const stamp=p.start?when(p.start):day(key);
  const title=competitions[p.league]||p.league||'Partita';
  const fixture=[p.home,p.away].filter(Boolean).join(' – ');
  const quote=(p.book||'Quota')+(p.at?' · '+when(p.at):'');
  const reason=(p.reason||'Motivazione non disponibile.').replace(/(\d)\.(\d)/g,'$1,$2');
  const action=actionTitle(p);
  const b=button(parent,'','panel shortlist',()=>{
    const out=infoSheet(fixture,title+' · '+stamp+' a Sydney');
    const card=add(out,'div','','panel prediction trial-detail');
    add(card,'small',originalMarket(p));
    add(card,'h3',action);
    add(card,'p',reason);
    const line=add(card,'div','','line');
    add(line,'b','Quota '+numQuote(p.price));
    add(line,'strong','Stima '+percent(100*p.probability));
    add(card,'small',quote+' · Teorica '+numQuote(1/p.probability));
    calibratedDetail(card,p);
    add(card,'b',p.status+(p.score?' · Finale '+p.score.join(' – '):''),'status '+tone(p.status));
    const win=euros(Math.round(t.stake*p.price)-t.stake,true);
    let note='Con '+compact(t.stake)+' virtuali, '+win+' se presa o '+euros(-t.stake,true)+' se persa.';
    if(p.status==='Presa'||p.status==='Persa') note='Netto simulato '+(p.status==='Presa'?win:euros(-t.stake,true));
    if(p.status==='Annullata') note='Scelta annullata, esclusa dal bilancio.';
    if(key>today()) note='Anteprima di domani, esclusa dal bilancio di oggi.';
    if(!inPeriod) note='Fuori dal periodo della simulazione.';
    add(card,'p',note,'notice');
    const match=fixtures(p.league).find(g=>g.home===p.home&&g.away===p.away&&Date.parse(g.start)===Date.parse(p.start));
    if(match) {
      const btn=button(out,'Dettagli della partita','cta',()=>openGame(match));
      icon(btn,'next');
    }
  });
  b.setAttribute('aria-haspopup','dialog');
  const line=add(b,'span','','pick-head');
  add(line,'b',index+1,'rank');
  const meta=add(line,'span');
  add(meta,'small',title+' · '+stamp);
  add(meta,'b',fixture);
  icon(line,'arrow');
  add(b,'strong',action,'pick-action');
  const brief=reason.split(/\. (?:Può perdere|Deve vincere|Per vincere servono)/)[0];
  add(b,'span',brief===reason?reason:brief+'.','pick-reason');
  const numbers=add(b,'span','','pick-numbers');
  for (const [label,value] of [['Quota',numQuote(p.price)],['Stima',percent(p.probability*100)]]) {
    const item=add(numbers,'span');
    add(item,'span',label);
    add(item,'b',value);
  }
  const foot=add(b,'span','','pick-foot');
  add(foot,'small',originalMarket(p)+' · '+quote);
  if (page==='esiti'||p.status!=='In attesa'||Date.parse(p.start)<=Date.now())
    add(foot,'b',p.status,'status '+tone(p.status));
}
function dayRows(offset) {
  return trialRows(boards.daily?.[nextDay(today(),offset)],trialRules());
}
function defaultDay() {
  return !dayRows(0).length&&dayRows(1).length?1:0;
}
function observations(slate) {
  return (slate?.watch||[]).filter(p=>Date.parse(p.start)>Date.now());
}
function calibratedDetail(box,p) {
  if(!p.version) return;
  add(box,'p','Stima sportiva '+percent(100*p.statProbability)+' · Ricalibrata '+percent(100*p.probability)+' · Per il pareggio '+percent(100/p.price)+'.');
  add(box,'p',p.status==='Esclusa'?'La stima è sotto il pareggio. Nessuna puntata simulata.':'La stima raggiunge il pareggio previsto a questa quota, prima dei costi.');
}
function watchList(rows) {
  const panel=add(main,'section','','panel watch');
  add(panel,'h2','Sotto soglia · '+rows.length);
  add(panel,'p','Queste partite restano fuori dal bilancio. La stima è più bassa della probabilità necessaria per andare in pari.');
  for(const p of rows) {
    const b=button(panel,'','watch-row',()=>{
      const match=fixtures(p.league).find(g=>g.home===p.home&&g.away===p.away&&Date.parse(g.start)===Date.parse(p.start));
      if(match) openGame(match);
    });
    b.setAttribute('aria-haspopup','dialog');
    add(b,'small',competitions[p.league]+' · '+time(p.start)+' · '+p.home+' – '+p.away);
    add(b,'b',actionTitle(p)+' · '+numQuote(p.price));
    add(b,'span','Stima '+percent(100*p.probability)+' · Serve '+percent(100/p.price));
    icon(b,'arrow');
  }
}
function dailyHome() {
  const key=nextDay(today(),dayOffset);
  const slate=boards.daily?.[key], t=trialRules();
  const switcher=add(main,'div','','switch day-choice');
  const labels=['Oggi','Domani'].map((label,i)=>label+' · '+day(nextDay(today(),i))+'  ('+dayRows(i).length+')');
  toggle(switcher,labels,dayOffset,i=>{dayOffset=i;render();});
  const rows=trialRows(slate,t);
  const intro=add(main,'div','','top-intro');
  add(intro,'b',t.policy?'Stime ricalibrate · v'+t.policy.version:'Quota ≥ '+numQuote(t.extra)+' · Stima ≥ '+percent(t.probability*100));
  const info=button(intro,'Criteri','link trial-info',dailyInfo);
  icon(info,'info');
  const note=key>t.end?(today()>t.end?'Prova conclusa · Fuori simulazione':'Fuori simulazione'):
    key<t.start?'Prova in arrivo':dayOffset?'Anteprima · Fuori dal bilancio di oggi':compact(t.stake)+' virtuali per singola';
  add(intro,'small',note+' · Orari di Sydney');
  const list=add(main,'ol','','top-list');
  rows.forEach((p,i)=>selectionRow(add(list,'li'),p,i,key));
  const missed=observations(slate);
  if(!rows.length) {
    const empty=add(main,'section','','panel no-choice');
    add(empty,'h2',slate?'Nessuna singola per ora':'Giornata in aggiornamento');
    if(slate) add(empty,'p',missed.length?'Nessuna quota supera tutti i controlli. Nessun importo impegnato.':'Non ci sono ancora scelte con stima e quota sufficienti.');
  }
  if(missed.length) watchList(missed);
  coveragePanel(slate?.coverage);
}
function coveragePanel(coverage) {
  const groups=Object.entries(coverage||{}).filter(([,c])=>c);
  if(!groups.length) return;
  const box=add(main,'section','','panel scan');
  add(box,'h2','Come nasce la lista');
  const totals=add(box,'div','','coverage-counts');
  const sum=k=>groups.reduce((n,[,c])=>n+(c[k]||0),0);
  for (const [k,text] of [['games','Partite'],['forecast','Con stima'],['priced','Con quota'],['eligible','Idonee']]) {
    const col=add(totals,'div');
    add(col,'b',groups.some(([,c])=>Number.isFinite(c[k]))?sum(k):'—');
    add(col,'small',text);
  }
  if(sum('eligible')>10) add(box,'p','Mostriamo le prime 10 su '+sum('eligible')+' partite che superano le soglie.');
  add(box,'p',boards.trial?.policy?'Le quote disponibili includono tutti i mercati rilevati. Per la Top 10 valutiamo la vincente nel basket e il totale di 2,5 gol nel calcio.':'Contiamo le partite con almeno una quota abbinata a una stima.');
  const more=add(box,'details','','trial-more coverage-details');
  add(more,'summary','Partite e mercati valutati');
  for(const [code,c] of groups) {
    const detail=add(more,'div','','trial-market');
    add(detail,'b',competitions[code]||code);
    add(detail,'small','Gare '+c.games+' · Con stima '+c.forecast+' · Con quota '+c.priced+' · Idonee '+(c.eligible??'—'));
    add(detail,'small',Object.entries(c.markets||{}).map(([m,n])=>m+' '+n).join(' · ')||'Nessun mercato valutato');
  }
  const link=button(box,'Vedi tutte le partite','hub-link',()=>navigate('partite'));
  icon(link,'next');
}
function trialTotals(rows,t) {
  const wins=rows.filter(p=>p.status==='Presa');
  const lost=rows.filter(p=>p.status==='Persa').length;
  const cancelled=rows.filter(p=>p.status==='Annullata').length;
  const pending=rows.length-wins.length-lost-cancelled;
  const stakedCents=(wins.length+lost)*t.stake;
  const returnedCents=wins.reduce((sum,p)=>sum+Math.round(p.price*t.stake),0);
  return {won:wins.length,lost,void:cancelled,pending,stakedCents,returnedCents,
    netCents:returnedCents-stakedCents,pendingCents:pending*t.stake};
}
function trialROI(stats) {
  if(!stats.stakedCents) return '—';
  return (stats.netCents>0?'+':'')+percent(100*stats.netCents/stats.stakedCents);
}
function dailyBalance() {
  const t=trialRules(), now=today();
  const head=add(main,'section','','trial-head');
  const label=add(head,'div','','heading');
  add(label,'h2',now>t.end?'Prova conclusa':now<t.start?'Prova in arrivo':'Prova in corso');
  const info=button(label,'Criteri','link',dailyInfo);
  icon(info,'info');
  add(head,'b',trialPeriod(t)+' · 30 giorni');
  add(head,'p',compact(t.stake)+' virtuali per scelta. Il calcolo include solo le scelte concluse entro oggi nel periodo di prova.');
  const dates=Object.keys(boards.daily||{}).filter(d=>d>=t.start&&d<=t.end&&d<=now).sort().reverse();
  const entries=dates.flatMap(key=>trialRows(boards.daily[key],t).map((p,index)=>({p,key,index})));
  const rows=entries.map(e=>e.p);
  const summary=boards.published&&dateKey(boards.published)===now&&boards.trial?.total
    ? boards.trial.total : trialTotals(rows,t);
  const {won,lost,pending,netCents,stakedCents,returnedCents,pendingCents}=summary;
  const card=add(main,'section','','panel trial-report');
  add(card,'h2','Top 10 · Tutti gli sport');
  const numbers=add(card,'div','','trial-numbers');
  for (const [title,value] of [['Saldo netto',euros(netCents,true)],['ROI',trialROI(summary)]]) {
    const col=add(numbers,'div');
    add(col,'small',title);
    add(col,'strong',value,color(netCents));
  }
  const counters=add(card,'div','','trial-counts');
  for(const [text,n] of [['Prese',won],['Perse',lost],['In attesa',pending],['Annullate',summary.void]]) {
    const col=add(counters,'div');
    add(col,'b',n);
    add(col,'small',text);
  }
  const sums=add(card,'div','','trial-sums');
  for (const [title,value] of [['Puntato',stakedCents],['Incassato',returnedCents],['In attesa',pendingCents]]) {
    const col=add(sums,'div');
    add(col,'small',title);
    add(col,'b',euros(value));
  }
  if (!won&&!lost) add(card,'p','Nessun esito valido per il calcolo del ROI.','trial-empty');
  else add(card,'p','Percentuale di successo · '+percent(100*won/(won+lost)),'trial-empty');
  const markets=add(card,'details','','trial-more trial-markets');
  add(markets,'summary','Per tipo di giocata');
  if (!entries.length) add(markets,'p','Nessuna scelta disponibile.');
  for (const market of new Set(rows.map(p=>p.market))) {
    const stats=trialTotals(rows.filter(p=>p.market===market),t);
    const item=add(markets,'div','','trial-market');
    const line=add(item,'div','','heading');
    add(line,'b',market);
    add(line,'b',euros(stats.netCents,true),color(stats.netCents));
    add(item,'small','Prese '+stats.won+' · Perse '+stats.lost+' · In attesa '+stats.pending+' · Annullate '+stats.void);
    add(item,'small','Puntato '+euros(stats.stakedCents)+' · Incassato '+euros(stats.returnedCents)+' · ROI '+trialROI(stats));
  }
  const log=add(card,'details','','trial-more trial-history');
  add(log,'summary','Storico delle scelte · '+entries.length);
  if (!entries.length) add(log,'p','Nessuna scelta registrata nel periodo.');
  let last;
  for(const {p,key,index} of entries) {
    if(last!==key) add(log,'h3',longDay(key));
    selectionRow(log,p,index,key);
    last=key;
  }
  add(main,'p','Il ROI è il saldo netto diviso per il puntato, in percentuale. Le scelte di domani, in attesa e annullate sono escluse.','recap');
}
function footballDetails(out,g) {
  const box=add(out,'div','','football-detail');
  const names=[g.home,g.away];
  const model=g.model;
  const number=(n,digits=2)=>Number.isFinite(n)?n.toLocaleString('it-IT',{maximumFractionDigits:digits}):'—';
  const panel=title=>{
    const section=add(box,'section','','panel');
    add(section,'h3',title);
    return section;
  };
  function expand(parent,title) {
    const details=add(parent,'details');
    add(details,'summary',title);
    return details;
  }
  function comparison(parent,label,teams,metrics) {
    const table=add(parent,'table');
    table.setAttribute('aria-label',label);
    const header=add(add(table,'thead'),'tr');
    for (const title of ['Squadra',...names]) add(header,'th',title).scope='col';
    const rows=add(table,'tbody');
    for (const [title,key] of metrics) {
      const row=add(rows,'tr');
      add(row,'th',title).scope='row';
      teams.forEach(team=>add(row,'td',number(team?.[key])));
    }
  }
  if (other===2) {
    const clubs=names.map(name=>data.clubs?.[name]);
    const season=panel('Statistiche di stagione');
    add(season,'p','Medie per partita · Football-Data'+(g.score?'. Possono includere gare successive a questa.':''));
    if (clubs.some(c=>c?.n)) {
      comparison(season,'Tiri e occasioni',clubs,[
        ['Partite','n'],['Tiri','shots'],['In porta','onTarget'],['Calci d’angolo','corners']
      ]);
      const extra=expand(season,'Gol attesi e disciplina');
      comparison(extra,'Qualità dei tiri e disciplina',clubs,[
        ['xG a favore','xg'],['xG contro','xga'],['Falli','fouls'],['Gialli','yellow'],['Rossi','red']
      ]);
      add(extra,'p','Gli xG misurano la qualità delle occasioni create e concesse. Il trattino indica un dato mancante.');
    } else add(season,'p','Medie di squadra non disponibili.');
    const players=panel('Gol e assist');
    add(players,'p','Totali stagionali dei giocatori presenti nelle classifiche BBC.');
    clubs.forEach((club,i)=>{
      const group=expand(players,names[i]);
      const list=club?.players;
      if (!list?.length) {
        add(group,'p','Dati individuali non disponibili.');
        return;
      }
      for (const p of list) {
        const player=expand(group,p.name);
        player.className='ft-player';
        add(player.firstElementChild,'b',number(p.goals)+' gol · '+number(p.assists)+' assist');
        const metrics=add(player,'dl');
        for (const [label,key] of [
          ['Presenze','games'],['Minuti','minutes'],['Tiri','shots'],['Tiri in porta','onTarget'],
          ['Precisione dei tiri','accuracyPct'],['Occasioni create','chancesCreated'],
          ['Passaggi','passes'],['Passaggi riusciti','passesCompleted']
        ]) {
          if (!Number.isFinite(p[key])) continue;
          add(metrics,'dt',label);
          add(metrics,'dd',number(p[key])+(key==='accuracyPct'?'%':''));
        }
      }
    });
    return;
  }
  if (other===1) {
    const prices=g.prices||[];
    const markets=[
      ['1X2','Esito finale · 1X2','1 casa · X pareggio · 2 trasferta'],
      ['Totale','Totale gol','Gol nei 90 minuti e recupero.'],
      ['Entrambe segnano','Entrambe segnano','Sì se segnano tutte e due, no se almeno una resta a zero.']
    ];
    for (const [market,title,description] of markets) {
      const lines=prices.filter(p=>p.market===market && p.text);
      if (!lines.length) continue;
      const section=panel(title);
      add(section,'p',description);
      for (const p of lines) {
        const line=add(section,'div','','ft-offer');
        add(line,'b',p.book);
        if (p.at) add(line,'small',when(p.at));
        add(line,'strong',p.text);
      }
    }
    if (!box.childElementCount) add(box,'p','Nessuna quota disponibile per questa partita.','empty');
    return;
  }
  if (g.score) {
    const result=add(box,'div','','ft-result');
    add(result,'b','Finale  '+g.score.join(' – '));
    if (g.ht) add(result,'span','Intervallo  '+g.ht.join(' – '));
  }
  if (!model) {
    add(box,'p',g.score?'Nessuna stima prepartita disponibile.':'Pronostico non ancora disponibile.','empty');
    return;
  }
  const distribution=panel('Probabilità 1X2');
  const probabilities=model.prob;
  const highest=Math.max(...probabilities);
  const choices=[g.home,'Pareggio',g.away];
  const signs=['1','X','2'];
  probabilities.forEach((value,i)=>{
    const row=add(distribution,'div','','ft-prob'+(value===highest?' ft-high':''));
    add(row,'b',signs[i]);
    add(row,'span',choices[i]);
    add(row,'strong',number(value*100,1)+'%');
    const bar=add(row,'div','','ft-track');
    bar.setAttribute('aria-hidden','true');
    add(bar,'div').style.width=(value*100)+'%';
  });
  const expected=add(distribution,'div','','ft-expected');
  add(expected,'h4','Gol previsti dal modello');
  names.forEach((name,i)=>{
    const line=add(expected,'div');
    add(line,'span',name);
    add(line,'b',number(model.expected[i]));
  });
  const method=expand(distribution,'Come nasce la stima');
  add(method,'p','Il modello considera i gol segnati e subiti prima di questa giornata e il vantaggio di giocare in casa.');
  comparison(method,'Dati prima della giornata',model.teams,[
    ['Partite','n'],['Vittorie','wins'],['Vinte nelle ultime 5','last5'],
    ['Gol fatti a gara','scored'],['Gol subiti a gara','allowed']
  ]);
  if (g.updated) add(distribution,'small','Aggiornamento · '+when(g.updated));

}

load().catch(()=>{
  main.replaceChildren();
  add(main,'p','Impossibile aprire le partite. Controlla la connessione e ricarica la pagina.','empty');
});
