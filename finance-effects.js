// Normalized amounts: outflow negative, received positive. Informational only.
// Never post these effects to expenses. A matched ledger record is evidence.
window.PSEffects=function(rows){
 const effects=new Map(),pairs=new Map(),purchases=new Map(),refunds=new Map();
 const group=(m,k,r)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(r)};
 const key=(r,id)=>JSON.stringify([r.account,r.currency,id]);
 const cents=r=>Math.round(Number(r.amount)*100);
 for(const r of rows){
  if(r.status!=='posted'||r.reconciliation!=='matched'||!Number.isSafeInteger(cents(r))||!cents(r))continue;
  const v=cents(r);
  if(['transfer_in','transfer_out','card_payment','card_credit'].includes(r.classification)&&r.original_id)
   group(pairs,JSON.stringify([r.currency,r.original_id]),r);
  if(r.classification==='purchase'&&v<0){purchases.set(key(r,r.transaction_id),r);effects.set(r,{cost:-v,liability:0})}
  if(r.classification==='refund'&&v>0&&r.original_id)group(refunds,key(r,r.original_id),r);
 }
 for(const [id,list] of refunds){
  if(!purchases.has(id)||list.reduce((v,r)=>v+cents(r),0)>-cents(purchases.get(id)))continue;
  for(const r of list)effects.set(r,{cost:-cents(r),liability:0});
 }
 for(const list of pairs.values()){
  if(list.length!==2)continue;
  const [a,b]=list.sort((x,y)=>cents(x)-cents(y));
  if(a.account===b.account||cents(a)+cents(b)!==0)continue;
  const card=a.classification==='card_payment'&&b.classification==='card_credit';
  if(!card&&!(a.classification==='transfer_out'&&b.classification==='transfer_in'))continue;
  effects.set(a,{cost:0,liability:0});
  effects.set(b,{cost:0,liability:card?-cents(b):0});
 }
 return effects;
}
