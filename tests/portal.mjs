// Synthetic local fixtures. Do not load config.js or connect to a project.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const read = file => fs.readFileSync(new URL('../'+file, import.meta.url),'utf8');
const app=read('app.js'), api=read('api.js');
function part(s,start,end) {
  const i=s.indexOf(start), j=s.indexOf(end,i+1);
  assert(i>=0&&j>i,start);
  return s.slice(i,j);
}
const lines=app.split('\n');
const f=vm.runInNewContext('(()=>{'+[
  ...lines.filter(l=>l.includes('const csvCell =')),
  part(app,'  function nyDay','  /* ---------- DEUDA'),
  part(app,'  function financeCSV','  function exportQB'),
  part(app,'  function parseCSV','  function importer'),
  part(api,'  async function financePages','  function liveAPI'),
  'return {paymentRemainders,finRows,finPeriod,finSum,financeCSV,bankHeaders,bankPreview,parseCSV,nyDay,financePages};})()'
].join('\n'));
assert.equal(f.nyDay('2026-12-27T04:59:59Z'),'2026-12-26');
assert.equal(f.nyDay('2026-07-01T04:00:00Z'),'2026-07-01');
const expenses=Array.from({length:215},(_,i)=>({id:i+1,spent_on:'2026-12-26',vendor:'=vendor,"quote"',amount:'1.19',project_id:'A'}));
expenses.push({id:'credit',spent_on:'2026-12-23',amount:'-2.50',project_id:'A'});
const payments=[{id:1,paid_on:'2026-12-22',amount:'4.50'}];
const receipts=[{id:1,paid_on:'2026-12-26',project_id:'A',amount:34},{id:2,paid_on:'2026-12-23',project_id:'B',amount:44},{id:3,project_id:'A',amount:54}];
const scope={start:'2026-12-21',through:'2026-12-27',project:'A',status:'Parcial'};
const rows=f.finPeriod(f.finRows(expenses,payments,receipts,'A'),scope.start,'2026-12-28');
assert.equal(rows.length,217);
assert.equal(f.finSum(rows),-119*215+250+3400);
const data=f.parseCSV(f.financeCSV(rows,{A:{name:'Project'}},scope));
assert.equal(data.length,218);
assert.equal(data.filter(r=>r[2]==='-1.19').length,215);
assert(data.some(r=>r[2]==='34.00'));assert(data.some(r=>r[2]==='2.50'));
assert(data.some(r=>r[1].startsWith("'=vendor")));
assert.throws(()=>f.financeCSV([...rows,rows[0]],{},scope));
assert.equal(f.finRows(expenses,payments,receipts,'unassigned').length,1);
const header=f.bankHeaders.join(',');
const bank=(id,account='abcde',amount='12.20',date='2026-12-26')=>['source',account,id,1,'posted',date,date,amount,'USD','refund'].join(',');
const view=(...lines)=>f.bankPreview([header,...lines].join('\n'),'credits-positive');
const ok=view(bank(1),bank(2),bank(1,'fghij'));
assert(ok.every(r=>!r.error&&r.cents===1220));
assert.equal(new Set(ok.map(r=>r.ref)).size,3);
assert.deepEqual(ok,view(bank(1),bank(2),bank(1,'fghij')));
assert.equal(f.bankPreview(header+'\n'+bank(1),'debits-positive')[0].cents,-1220);
assert(view(bank(1),bank(1),bank(2,'1234'),bank(3,'abcde','0.004'),bank(4,'abcde','5','2026-02-29')).every(r=>r.error));
assert.throws(()=>view('"unfinished'));
const pages=await f.financePages(()=>({range:async start=>({count:5301,data:Array.from({length:Math.min(221,5301-start)},(_,i)=>({id:start+i}))})}));
assert.equal(pages.length,5301);
await assert.rejects(f.financePages(()=>({range:async()=>({count:2,data:[{id:1}]})})));
await assert.rejects(f.financePages(()=>({range:async()=>({count:2,data:[]})})));
await assert.rejects(f.financePages(()=>({range:async start=>({count:start?3:2,data:[{id:start}]})})));
assert(!app.includes('API.importExpenses('));
assert(!app.includes('API.deleteExpense('));
assert.equal(api.match(/Importación bancaria desactivada/g).length,2);
console.log('OK portal synthetic: full CSV 217, filters, signs, references, importer preview, NY dates, pagination 5301 and fail-closed reads.');
const fixtures=[
  [{id:'worker',full_name:'Test',compensation_class:'external'}],
  [{worker_id:'worker',rate_amount:20,rate_unit:'day'}],
  [{id:'S',worker_id:'worker',amount:20,project_id:'A',work_date:'2026-12-21'}],
  [{id:'D',labor_shift_id:'S',expense_id:'prior',paid_on:'2026-12-21',amount:8}]
];
const calls=[];
const API={
  sb:{rpc:async(name,params)=>{if(name==='ps_fin_allowed')return {data:true};calls.push({name,params});return {error:null};}},
  laborExpenses:async()=>[{id:'prior',project_id:'A',amount:8},{id:'link',project_id:'A',amount:12}],
  financePages:async()=>fixtures.shift()||[],
};
function h(tag,attrs,...children){
  const result={tag,children:[],...attrs,append(...kids){this.children.push(...kids.flat(Infinity).filter(Boolean))},
  addEventListener(name,fn){this[name]=fn}};
  result.append(...children);
  return result;
}
const allNodes=n=>n?.tag?[n,...n.children.flatMap(allNodes)]:[];
const fill=(n,...children)=>{n.children=[];n.append(...children)};
const payroll=vm.runInNewContext('(()=>{'+part(app,'  function nyDay','  /* ---------- DEUDA')+
  part(app,'  async function payrollMobileCard','  async function trackerReconciliationCard')+
  'return payrollMobileCard;})()',{
  h,fill,API,field:(lbl,x)=>h('label',null,lbl,x),isFinance:()=>true,t:k=>k,money:String,refresh:()=>{},toast:()=>{},askConfirm:async()=>true,
});
const slot=h('slot');
await payroll(slot,[{id:'A',name:'Test project'}],scope);
const [,payment]=allNodes(slot).filter(n=>n.tag==='form');
assert.ok(payment);
const [,link]=allNodes(payment).filter(n=>n.tag==='select');
assert.deepEqual(link.children.map(n=>n.value),['','link']);
link.value='link';
const submit=()=>payment.onsubmit({preventDefault(){}});
await Promise.all([submit(),submit()]);
assert.equal(calls.length,1);
assert.equal(calls[0].name,'record_labor_payment');
assert.equal(calls[0].params.p_existing_expense,'link');
assert.equal(calls[0].params.p_amount,12);
console.log('OK mobile payroll synthetic: existing expense, partial prior settlement, double-submit blocked.');

const payrollCost=[{id:10,category:'labor',project_id:'A',spent_on:'2026-12-22',amount:7}];
const links=[{payment_id:1,expense_id:10,project_id:'A',amount:3,occurred:'2026-12-22'}];
const remaining=()=>f.paymentRemainders(payments,payrollCost,links,'2026-12-21','2026-12-28');
assert.equal(remaining()[0].amount,1.5);
links[0].amount=4.50;assert.equal(remaining().length,0);
links[0].amount=5;assert.throws(remaining);
console.log('OK verified grouped payroll keeps residual, removes only proven overlap, rejects over-allocation.');
