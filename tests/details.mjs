import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
class Node {
  children=[]; events={};textContent='';
  append(...kids){this.children.push(...kids)}
  replaceChildren(...kids){this.children=kids}
  addEventListener(k,f){this.events[k]=f}
  setAttribute(){}
  get text(){return this.textContent+' '+this.children.map(k=>k.text).join(' ')}
}
let permit=true,tableCalls=0;
const seed={};
const db={rpc:async name=>{assert.equal(name,'ps_fin_allowed');return {data:permit}},from(name){
  tableCalls++;return {name,select(){return this},eq(){return this},order(){return this},in(){return this}};
}};
const window={API:{financePages:async build=>seed[build().name]||[]}};
vm.runInNewContext(fs.readFileSync(new URL('../finance-details.js',import.meta.url),'utf8'),{window,document:{createElement:()=>new Node()}});
const root=new Node();
for(const t of ['bank','family','sources','debt']){
  await window.PSDetails(root,db,t,'Proven');
  assert.match(root.text,/Sin datos verificables/);
  assert.doesNotMatch(root.text,/\$0/);
}
permit=false;tableCalls=0;
await window.PSDetails(root,db,'sources','Proven');
assert.equal(tableCalls,0);assert.match(root.text,/Sin acceso/);
permit=true;
seed.ps_fin_accounts=[{id:'A',entity:'Proven',institution:'Test',product:'Test',currency:'USD'}];
seed.ps_fin_debt=[{account:'A',revision:1,balance:534},{account:'A',revision:2,balance:200,minimum:100,due:'2020-01-01',credit_limit:400,rejected:true}];
await window.PSDetails(root,db,'debt','Proven');
assert.match(root.text,/Pago rechazado/);
const all=n=>[n,...n.children.flatMap(all)];
const input=all(root).find(x=>x.events.input);
input.value='25';input.events.input();
assert.match(root.text,/43.75 %/);
input.value='225';input.events.input();assert.match(root.text,/Indica un pago/);
assert.equal(seed.ps_fin_debt[1].balance,200);
console.log('OK details synthetic: 4 empty tabs, denied permission, simulation, alerts, unchanged debt.');
