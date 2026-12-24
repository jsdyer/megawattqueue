export const CLOSED=['Recently Cancelled','Recently Energized'];
export function group(status) {
  return status?.startsWith('Cluster ')?'Cluster':status;
}
export function mw(p) {
  const values=p.changes.map(c=>c[1]).filter(Number.isFinite);
  if(!values.length)return null;
  return Math.round(values.reduce((a,b)=>a+b,0)*1000)/1000;
}
export function bucket(records,unit){
  const vals={};
  for(const p of records){
    const key=group(p.status);
    if(CLOSED.includes(key))continue;
    const n=unit==='count'?1:mw(p);
    if(n!==null)vals[key]=(vals[key]||0)+n;
  }
  return {vals,sum:Math.round(Object.values(vals).reduce((a,b)=>a+b,0)*1000)/1000};
}
export function findProjects(books,period,search,status,sort){
  const tokens=search.toLowerCase().trim().split(/\s+/);
  const results=new Map();
  const names=new Map();
  for(const {projects} of Object.values(books)){
    for(const p of projects){
      if(!names.has(p.id))names.set(p.id,new Set());
      names.get(p.id).add(p.name);
    }
  }
  for(const [month,book] of Object.entries(books)){
    if(period&&month!==period)continue;
    for(const p of book.projects){
      if(status&&group(p.status)!==status)continue;
      const text=[...names.get(p.id),p.area,p.id,p.type].join(' ').toLowerCase();
      if(tokens.every(t=>text.includes(t)))results.set(p.id,{...p,month});
    }
  }
  return [...results.values()].sort((a,b)=>(sort==='largest'?(mw(b)??-Infinity)-(mw(a)??-Infinity):
    sort==='stage'?b.stage-a.stage:0)||a.id.localeCompare(b.id));
}
export function ledger(books,id){
  return Object.entries(books).map(([month,book])=>({month,p:book.projects.find(r=>r.id===id)}));
}
export function milestones(series){
  const changes=[];
  let previous;
  for(const {month,p} of series){
    const key=p?JSON.stringify([p.status,p.stage,p.name,p.changes,p.type,p.included,p.process]):null;
    if(key!==previous&&(p||previous))changes.push({month,p});
    previous=key;
  }
  return changes;
}
export function calendar(months){
  const [year,m]=months[0].split('-').map(Number);
  const list=[];
  for(let i=year*12+m-1;i<=9999*12;i++){
    const val=Math.floor(i/12)+'-'+String(i%12+1).padStart(2,'0');
    list.push(val);
    if(val===months.at(-1))break;
  }
  return list;
}
export function csv(rows,books){
  const safe=cell=>{
    let s=String(cell??'');
    if(typeof cell==='string'&&/^\s*[=+@-]/.test(s))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  };
  return [['edition','project_id','name','planning_area','status','stage','mw_type','process','DTS_MW_change','requested_steps','source_row','workbook'],...rows.map(p=>
    [p.month,p.id,p.name,p.area,p.status,p.stage,p.type,p.process,mw(p),p.changes.map(([i,n,d])=>'EN'+i+' '+(n??'')+' '+(d??'')).join(' | '),p.line,books[p.month].url]
  )].map(row=>row.map(safe).join(',')).join('\r\n');
}
