import {bucket,calendar,csv,findProjects,group,ledger,milestones,mw} from './model.mjs';
const $=id=>document.getElementById(id);
const tag=(name,text,cls)=>{
  const e=document.createElement(name);
  if(text!==undefined)e.textContent=text;
  if(cls)e.className=cls;
  return e;
};
const button=(label,f,cls)=>{
  const el=tag('button',label,cls);
  el.onclick=f;
  return el;
};
function link(label,url){
  const a=tag('a',label);
  if(['www.aeso.ca','aeso.ca'].includes(new URL(url).hostname)&&url.startsWith('https:'))a.href=url;
  return a;
}
function date(s,full=false){
  if(!s)return 'Not listed';
  if(!/^\d{4}-\d{2}(-\d{2})?$/.test(s))return s;
  return new Date((s.length===7?s+'-01':s)+'T12:00:00Z').toLocaleDateString('en-CA',
    {timeZone:'UTC',month:full?'long':'short',year:'numeric',day:s.length===10?'numeric':undefined});
}
const format=n=>n==null?'—':n.toLocaleString('en-CA',{maximumFractionDigits:3});
const load=p=>mw(p)===null?'No numeric change':format(mw(p))+' MW';
const colors={'Active':'#b0fa83','ISD Under Review':'#ffb65d','Cluster':'#73c7ff','On Hold':'#c4b1fc','Recently Cancelled':'#ff8e85','Recently Energized':'#4ef3d4'};
const short=s=>s==='ISD Under Review'?'Date under review':s;
const statuses=Object.keys(colors);
function setup(data){
  const books=data.months, months=Object.keys(books).sort(), timeline=calendar(months), projects=new Map();
  for(const m of months)for(const r of books[m].projects)projects.set(r.id,r);
  const monthLabel=m=>date(m,!matchMedia('(max-width:540px)').matches);
  const params=new URLSearchParams(location.hash.slice(1));
  let m=months.includes(params.get('month'))?params.get('month'):data.latest;
  let unit=params.get('unit')==='load'?'load':'count', rows=[], limit=12;
  const missing=timeline.filter(key=>!books[key]);
  const pairs=data.pairs.filter(pair=>pair.every(id=>projects.has(id)));
  const reports=[...projects.values()].sort((a,b)=>a.name.localeCompare(b.name));
  const choices=['a','b'];
  for(const [index,side] of choices.entries()){
    $(side).replaceChildren(...reports.map(p=>new Option(p.id+' · '+p.name,p.id)));
    $(side).value=projects.has(params.get(side))?params.get(side):(pairs[0]?.[index]??reports[index].id);
    $(side).onchange=()=>{compare();sync()};
  }
  $('month').replaceChildren(...months.slice().reverse().map(k=>new Option(date(k,true),k)));
  $('month').onchange=e=>select(e.target.value);
  $('cursor').max=months.length-1;
  $('cursor').oninput=e=>select(months[+e.target.value]);
  $('back').onclick=()=>select(months[months.indexOf(m)-1]);
  $('next').onclick=()=>select(months[months.indexOf(m)+1]);
  $('first').textContent=date(months[0]);
  $('last').textContent=date(months.at(-1));
  $('gap').textContent=missing.length?missing.map(v=>date(v)).join(', ')+' missing':'Monthly';
  $('count').onclick=()=>{unit='count';renderChart();sync()};
  $('load').onclick=()=>{unit='load';renderChart();sync()};
  const countCancelled=[...new Set(Object.values(books).flatMap(x=>x.projects.filter(p=>p.status==='Recently Cancelled').map(p=>p.id)))].length;
  $('coverage').textContent=months.length+' monthly files, '+projects.size+' unique data load IDs and '+countCancelled+
    ' IDs explicitly marked cancelled at least once. Most recent edition '+date(data.latest,true)+'. Sources checked '+date(data.checked,true)+'.'+
    (missing.length?' Missing editions in the source archive at collection time include '+missing.map(v=>date(v)).join(', ')+'.':'');
  $('editions').replaceChildren(...months.slice().reverse().map(k=>{
    const box=tag('div',undefined,'row'), book=books[k];
    box.append(link(date(k,true)+' · XLSX',book.url),tag('span',book.projects.length+' records · captured '+date(book.captured)+(book.earlier?.length?' · '+book.earlier.length+' previous versions in JSON':'')));
    return box;
  }));
  const bars=new Map(), visibleDates=timeline;
  $('bars').style.setProperty('--dates',visibleDates.length);
  for(const key of visibleDates){
    const item=button('',()=>select(key),'period');
    item.disabled=!books[key];
    item.setAttribute('aria-label',date(key,true));
    item.setAttribute('data-month',key);
    bars.set(key,item);
    $('bars').append(item);
  }
  function sync(){
    const state=new URLSearchParams({month:m,a:$('a').value,b:$('b').value,unit});
    history.replaceState(null,'','#'+state);
    $('copied').textContent='';
  }
  function select(key){
    if(!books[key])return;
    m=key;
    renderChart();compare();search();sync();
  }
  function renderChart(){
    const stats=new Map(months.map(key=>[key,bucket(books[key].projects,unit)]));
    const {sum,vals}=stats.get(m), max=Math.max(...Array.from(stats.values()).map(b=>b.sum),1);
    const ids=months.indexOf(m), last=months[ids-1], suffix=unit==='count'?'':' MW';
    const priorYear=(+m.slice(0,4)-1)+m.slice(4);
    const base=stats.has(priorYear)?priorYear:last;
    $('month').value=m;
    $('back').disabled=ids===0;
    $('next').disabled=ids===months.length-1;
    $('cursor').value=ids;
    $('cursor').setAttribute('aria-valuetext',date(m,true));
    $('count').setAttribute('aria-pressed',unit==='count');
    $('load').setAttribute('aria-pressed',unit==='load');
    $('aggregate').textContent=format(sum)+suffix;
    $('caption').textContent=(unit==='count'?'Open requests':'Requested load change')+' · '+monthLabel(m);
    const delta=base?Math.round(1000*(sum-stats.get(base).sum))/1000:null;
    $('change').textContent=base?((delta>0?'+':'')+format(delta)+suffix):'—';
    $('baseline').textContent=base?'Since '+monthLabel(base):'Earliest edition';
    const chartTypes=statuses.filter(k=>months.some(v=>Object.hasOwn(stats.get(v).vals,k)));
    $('legend').replaceChildren(...chartTypes.map(s=>{
      const key=tag('div'),dot=tag('i');
      dot.style.background=colors[s];
      key.append(dot,tag('span',short(s)),tag('b',format(vals[s]||0)+suffix));
      return key;
    }));
    for(const [key,b] of bars){
      b.setAttribute('aria-pressed',key===m);
      if(!stats.has(key)){b.title=date(key)+' · No edition';continue}
      const point=stats.get(key), title=date(key)+ ' · '+format(point.sum)+(suffix||' open projects');
      b.title=title;
      b.setAttribute('aria-label',title);
      b.replaceChildren(...chartTypes.map(s=>{
        const strip=tag('span');
        strip.style.height=100*(point.vals[s]||0)/max+'%';
        strip.style.background=colors[s];
        return strip;
      }));
    }
    $('book').href=books[m].url;
    $('definition').textContent=unit==='count'?'Each bar counts open IDs. Select a bar to explore it.':'Sum of requested DTS changes. Actual electricity use is unknown.';
  }
  const turn=['2025-10','2025-11'];
  if(turn.every(s=>books[s])){
    const [o,n]=turn.map(t=>bucket(books[t].projects,'count').vals);
    $('contrast').textContent='From October to November 2025, active requests fell from '+o.Active+' to '+n.Active+' while dates under review rose from '+o['ISD Under Review']+' to '+n['ISD Under Review']+'.';
    $('turn').onclick=()=>{unit='count';select(m===turn[0]?turn[1]:turn[0]);$('main').scrollIntoView()};
  } else $('turn').closest('aside').hidden=true;
  const phase=data.contracts.at(-1);
  const allocations=Object.entries(phase.mw), size=Object.values(phase.mw).reduce((a,b)=>a+b,0);
  $('contracts').textContent=format(size)+' MW allocated';
  $('allocation').href=data.phase1;
  $('allocationText').textContent='Separate from the selected workbook. AESO reported these Phase 1 load contracts in its large load summary, checked '+date(data.checked)+'.';
  allocations.forEach(([id,value],i)=>{
    const bit=tag('div',format(value)+' MW');
    bit.style.flexGrow=value;
    bit.style.background=Object.values(colors)[i%statuses.length];
    $('split').append(bit);
    const label=projects.get(id)?.name||id;
    $('parties').append(tag('span',label+' · '+(value/size*100).toFixed(1)+'%'));
  });
  const names={'P2936':'Greenlight','P3083':'Keephills','P3151':'Greenlight 1.2','P3152':'Keephills 1.2'};
  for(const [first,second] of pairs){
    const shortcut=first==='P3153'?'Two cancellations':(names[first]||first)+' / '+(names[second]||second);
    $('examples').append(button(shortcut,()=>{
      $('a').value=first;$('b').value=second;
      const both=months.filter(month=>[first,second].every(id=>books[month].projects.some(p=>p.id===id)));
      select(both.at(-1)??data.latest);
    }));
  }
  function card(target,id){
    const series=ledger(books,id), chosen=series.find(point=>point.month===m).p;
    const first=series.find(point=>point.p),last=series.filter(point=>point.p).at(-1);
    const box=$(target);
    box.replaceChildren();
    const heading=tag('div',undefined,'row cardhead');
    heading.append(tag('strong',chosen?load(chosen):'—'),tag('span',chosen?short(chosen.status):'No listing','flag'));
    box.append(heading,tag('p',chosen?chosen.name:last.p.name+' · last listed '+date(last.month),'fullname'));
    if(chosen){
      box.append(tag('p',chosen.area+' · Stage '+chosen.stage+' · '+chosen.process+' · '+chosen.type,'sub'));
      const amount=tag('div',undefined,'steps');
      for(const [n,value,when] of chosen.changes){
        const line=tag('div',undefined,'row');
        line.append(tag('b',value==null?'Note':'Step '+n+' · '+format(value)+' MW'),tag('span',when==='Under Review'?'Under review':date(when)));
        amount.append(line);
      }
      box.append(amount,tag('p','Applied '+date(chosen.applied)+' · '+(chosen.included?'Included in planning':'Outside planning forecast'),'sub'),
      link(date(m)+' · Excel row '+chosen.line,books[m].url));
    }else{
      box.append(tag('p','This ID has no Data Load row for '+date(m)+'. Its previous or next listing may have different scope.','sub'),
       button('Go to '+date(last.month),()=>select(last.month)));
    }
    const strip=tag('div',undefined,'strip');
    for(const key of timeline){
      const row=series.find(s=>s.month===key)?.p;
      const bit=button('',()=>select(key));
      bit.style.backgroundColor=row?colors[group(row.status)]:'#dce4e5';
      bit.title=date(key)+' · '+(row?short(row.status)+' · '+load(row):books[key]?'No listing':'No edition');
      bit.setAttribute('aria-label',bit.title);
      bit.setAttribute('aria-pressed',m===key);
      bit.disabled=!books[key];
      strip.append(bit);
    }
    box.append(strip,tag('p',date(months[0])+' – '+date(months.at(-1))+' · First listed here '+date(first.month),'sub'));
    const log=tag('details'), changes=milestones(series);
    log.append(tag('summary','Listing history · '+changes.length+' entries'));
    for(const {month,p} of changes.reverse()){
      const node=tag('div',undefined,'event');
      node.append(button(date(month),()=>select(month)));
      if(p){
        node.append(tag('p',p.name+' · '+short(p.status)+' · Stage '+p.stage+' · '+load(p)+' · '+p.changes.map(c=>date(c[2])).join(' / ')));
      }else node.append(tag('p','No Data Load listing in this edition.'));
      log.append(node);
    }
    box.append(log);
    return chosen;
  }
  function compare(){
    const a=card('left',$('a').value), b=card('right',$('b').value);
    const result=$('difference');
    result.textContent=date(m,true)+' · ';
    if(a&&b&&mw(a)!==null&&mw(b)!==null){
      const diff=Math.abs(mw(a)-mw(b));
      result.textContent+=diff===0?'Both rows show the same load change.':(mw(a)>mw(b)?a.id:b.id)+' lists '+format(diff)+' MW more requested load than '+(mw(a)>mw(b)?b.id:a.id)+'.';
    }else result.textContent+='Select an edition with a load change for both projects to compare amounts.';
  }
  $('share').onclick=async()=>{
    sync();
    try{await navigator.clipboard.writeText(location.href);$('copied').textContent='Link copied.'}
    catch{$('copied').textContent=location.href}
  };
  $('status').append(new Option('All statuses',''),...statuses.map(s=>new Option(short(s),s)));
  $('status').onchange=$('scope').onchange=$('sort').onchange=$('search').oninput=()=>{limit=12;search()};
  $('clear').onclick=()=>{$('search').value='';$('status').value='';$('scope').value='month';$('sort').value='largest';limit=12;search()};
  $('cancel').onclick=()=>{$('search').value='';$('status').value='Recently Cancelled';$('scope').value='archive';limit=12;search()};
  $('more').onclick=()=>{limit+=20;search()};
  function search(){
    const all=$('scope').value==='archive';
    rows=findProjects(books,all?null:m,$('search').value,$('status').value,$('sort').value);
    $('hits').textContent=rows.length+' project IDs · '+(all?'Last matching row per ID across all editions':date(m,true));
    $('csv').disabled=!rows.length;
    $('more').hidden=rows.length<=limit;
    $('list').replaceChildren(...rows.slice(0,limit).map(p=>{
      const row=tag('div',undefined,'record');
      const desc=tag('div');
      desc.append(tag('b',p.name),tag('p',p.id+' · '+p.area+' · '+date(p.month)));
      const num=tag('div');
      num.append(tag('b',load(p)),tag('p',short(p.status)+' · Stage '+p.stage));
      const parts=tag('div',undefined,'row');
      for(const side of choices){
        const btn=button('Set '+side.toUpperCase(),()=>{
          $(side).value=p.id;select(p.month);$('compare').scrollIntoView();$(side).focus({preventScroll:true});
        });
        btn.setAttribute('aria-label','Set '+p.id+' as comparison '+side.toUpperCase());
        parts.append(btn);
      }
      row.append(desc,num,parts);
      return row;
    }));
  }
  $('csv').onclick=()=>{
    const url=URL.createObjectURL(new Blob(['\uFEFF',csv(rows,books)],{type:'text/csv;charset=utf-8'}));
    const a=tag('a');a.href=url;a.download='megawatt-queue-'+($('scope').value==='month'?m:'archive')+'.csv';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
  };
  renderChart();compare();search();
  $('loading').hidden=true;$('app').hidden=false;
}
fetch('./queue.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(setup).catch(error=>{
  $('loading').textContent='The saved project list could not load. Retry or open the original AESO spreadsheets below.';
  console.error(error);
});
