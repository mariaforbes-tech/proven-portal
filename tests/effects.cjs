const assert=require('node:assert/strict');global.window={};require('../finance-effects.js');
const row=(account,classification,amount,original_id='pair')=>({account,classification,amount,original_id,currency:'USD',status:'posted',reconciliation:'matched'});
const data=[row('cash','card_payment',-100),row('card','card_credit',100),row('a','transfer_out',-50,'transfer'),row('b','transfer_in',50,'transfer'),{...row('card','purchase',-140),transaction_id:'txn'},row('card','refund',40,'txn')];
const m=window.PSEffects(data);
assert.equal(m.size,6);
assert.deepEqual([...m.values()].map(x=>x.cost),[14000,-4000,0,0,0,0]);
assert.equal([...m.values()].reduce((a,x)=>a+x.liability,0),-10000);
assert.equal(window.PSEffects([data[0]]).size,0);
assert.equal(window.PSEffects([data[0],data[1],data[1]]).size,0);
assert.equal(window.PSEffects([data[5]]).size,0);
console.log('PASS matched card settlement, internal transfer, refund, missing and ambiguous pairs')
