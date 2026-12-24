import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {bucket,calendar,csv,findProjects,ledger,milestones,mw} from '../web/model.mjs';
const {months:books}=JSON.parse(readFileSync(new URL('../web/queue.json',import.meta.url)));
const sample=books['2026-12'].projects;
test('open IDs, cluster and DTS across all phases exclude terminal statuses',()=>{
  assert.deepEqual(bucket(sample,'count'),{sum:65,vals:{Active:26,Cluster:9,'ISD Under Review':30}});
  assert.equal(bucket(sample,'load').sum,27804.79);
  assert.equal(mw({changes:[[1,null,'note']]}),null);
  assert.equal(mw({changes:[[1,0,null]]}),0);
  assert.equal(bucket(['Recently Cancelled','Recently Energized'].map(status=>({status})),'count').sum,0);
});
test('Greenlight search finds the historical name and schedule changes appear once',()=>{
  const result=findProjects(books,'2026-08','Greenlight P2936','','stage');
  assert.equal(result.length,1);
  assert.equal(mw(result[0]),970);
  const events=milestones(ledger(books,'P3083'));
  assert.ok(events.some(e=>e.month==='2026-09'&&e.p.changes.every(c=>/Under Review/i.test(c[2]))));
  assert.equal(findProjects(books,null,'P3153','Recently Cancelled','id').length,1);
});
test('new project outside presets, missing edition and disappearance are distinct',()=>{
  const p={...sample[0],id:'P99000',status:'Cluster 45',name:'  =X,"name"'};
  const custom={'2026-12':{projects:[p],url:'a'},'2027-02':{projects:[]}};
  assert.deepEqual(calendar(Object.keys(custom)),['2026-12','2027-01','2027-02']);
  assert.equal(milestones(ledger(custom,p.id)).at(-1).p,undefined);
  assert.deepEqual(findProjects(custom,null,'','Recently Cancelled','id'),[]);
  const matches=findProjects(custom,null,p.id,'Cluster','id');
  assert.equal(matches.length,1);
  assert.ok(csv(matches,custom).includes(`"'  =X,""name"""`));
});
