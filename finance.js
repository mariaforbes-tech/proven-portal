/* PS-CFO F1. Existing portal session only. No financial state in web storage. */
(() => {
'use strict';
const labels={summary:'Dirección',weekly:'Weekly Budget',fixed:'Obligaciones',projects:'Obras',ar:'Cartera',labor:'Nómina',sources:'Fuentes y proveedores',debt:'Crédito',bank:'Conciliación',family:'Familia',history:'Versiones'};
const scenarios={confirmed:'Confirmado',likely:'Probable',conservative:'Sin nuevos cobros',delay7:'Cobros +7 días',delay14:'Cobros +14 días'};
const kinds={opening:'Apertura conciliada',income:'Entrada prevista',out:'Compromiso',reserve:'Reserva independiente',fixed:'Obligación recurrente',received:'Entrada recibida',paid:'Pago realizado',transfer:'Transferencia interna',released:'Liberación de reserva',reversal:'Reversión',rejected:'Rechazado',snapshot:'Versión aprobada'};
const cats={opening:['checking','savings','cash'],income:['Cobro','Factura','Otros','Anticipo'],out:['Nómina','Subcontratos','Materiales','Operación','Fijos','Mínimo de deuda','Abono adicional','Impuestos','Transferencia externa','Familia'],reserve:['Terminación','Materiales','Nómina','Impuestos','Contingencia','Colchón']};
const NY=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'America/New_York'});
const shift=(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10);
const monday=d=>shift(d,-((new Date(d).getUTCDay()+6)%7));
const cash=v=>v==null?'Pendiente':Number(v).toLocaleString('en-US',{style:'currency',currency:'USD'});
function el(p,t,s,cls){const e=document.createElement(t);if(s!=null)e.textContent=s;if(cls)e.className=cls;p.append(e);return e}
function button(p,s,fn){const b=el(p,'button',s);b.type='button';b.onclick=fn;return b}
function input(p,label,type,value,opts){
 const l=el(p,'label',label),e=el(l,opts?'select':'input');
 if(opts)for(const [k,v] of Object.entries(opts))e.add(new Option(v,k));else e.type=type;
 if(value!=null)e.value=value;return e
}
function box(p,s){const e=el(p,'section',null,'psbox');el(e,'h3',s);return e}
function grid(p){return el(p,'div',null,'psgrid')}
function table(p,head,rows){
 if(!rows.length){el(p,'p','Sin registros para este alcance.');return}
 const frame=el(p,'div',null,'pswrap'),t=el(frame,'table'),tr=el(el(t,'thead'),'tr'),body=el(t,'tbody');
 for(const name of head)el(tr,'th',name);
 for(const row of rows){let tr=el(body,'tr');for(const v of row)el(tr,'td',v??'Pendiente')}
}
async function read(q){let r=await q;if(r.error)throw r.error;return r.data}
let open=()=>{};
async function mount(root){
 if(!root||!window.API?.sb)return;
 const db=window.API.sb;
 if(!await read(db.rpc('ps_fin_allowed'))||!root.isConnected)return;
 let week=monday(NY()),scope='Proven',scenario='confirmed',cut=null,tab='summary',seq=0;
 root.replaceChildren();
 const nav=el(root,'nav',null,'psnav'),controls=grid(root),status=el(root,'p'),panel=el(root,'div');
 status.setAttribute('role','status');
 const tabs=Object.entries(labels).map(([key,label])=>[key,button(nav,label,()=>go(key))]);
 const when=input(controls,'Semana de Nueva York','date',week);
 const who=input(controls,'Ámbito','',scope,Object.fromEntries(['Proven','Ana','Juliana','Hogar','Miguel','Independiente'].map(x=>[x,x])));
 const mode=input(controls,'Escenario','',scenario,scenarios);
 const end=input(controls,'Corte opcional','date','');
 function dates(){when.value=week;end.min=week;end.max=shift(week,90);end.value=cut||''}
 dates();
 when.onchange=()=>{if(when.value){week=monday(when.value);cut=null;dates();go(tab)}};
 who.onchange=()=>{scope=who.value;go(['projects','ar','labor'].includes(tab)?'weekly':tab)};
 mode.onchange=()=>{scenario=mode.value;go(tab)};
 end.onchange=()=>{if(end.checkValidity()){cut=end.value||null;go(tab)}else end.reportValidity()};
 button(controls,'Actualizar',()=>go(tab));
 let lastKey='',lastDate='';
 open=go;
 async function go(key,quiet=false){
  if(!root.isConnected)return;
  if(['projects','ar','labor'].includes(key)){scope='Proven';who.value=scope}
  tab=key;const generation=++seq,signature=JSON.stringify([tab,week,scope,scenario,cut]),body=document.createElement('div');
  for(let [t,b] of tabs)b.setAttribute('aria-pressed',String(t===tab));
  if(lastKey!==signature)panel.replaceChildren();
  if(!quiet)status.textContent='Consultando datos…';
  try{
   if(!await read(db.rpc('ps_fin_allowed'))){root.replaceChildren();return}
   if(generation!==seq)return;
   if(['projects','ar','labor'].includes(tab))await window.PSOps(body,db,tab);
   else if(['sources','debt','bank','family'].includes(tab))await window.PSDetails(body,db,tab,scope);
   else {
    let f=await read(db.rpc('ps_fin_forecast',{week_of:week,area:scope,scenario,cutoff:cut}));
    if(generation!==seq)return;
    const items=f.items||[],actual=f.actuals||[],rows=f.weeks,r=rows[0];
    const hasOut=items.some(i=>i.kind==='out'||i.kind==='fixed');
    const coverage={realized:actual.length>0,incoming:items.some(i=>i.kind==='income'),outgoing:hasOut,reserved:items.some(i=>i.kind==='reserve')};
    const weeklyCell=(x,key)=>coverage[key]===false?'Sin registros':cash(x[key]);
    el(body,'p',scope+' · '+week+' — '+shift(week,6)+' · '+scenarios[scenario]+(cut?' · Corte '+cut:'')+' · Datos parciales hasta conciliación. La proyección usa asignaciones aprobadas de esta vista.');
    if(tab==='summary'||tab==='weekly'){
     let metrics=grid(body);
     function tile(name,v,detail){let b=button(metrics,name+'\n'+v,()=>go(detail));b.className='psmetric'}
     tile('Apertura conciliada',cash(f.opening),'weekly');tile('Compromisos restantes',hasOut?cash(r.outgoing):'Pendiente','fixed');
     tile('Reservas independientes',items.some(i=>i.kind==='reserve')?cash(r.reserved):'Pendiente','weekly');
     tile('Caja libre proyectada',cash(r.free),'weekly');tile('Cobros del escenario',items.some(i=>i.kind==='income')?cash(r.incoming):'Pendiente','weekly');
     tile('Primer déficit',f.opening==null?'Pendiente':f.first_deficit||'No previsto','weekly');
     el(body,'p','Mínimo del escenario '+(f.opening==null?'pendiente':cash(Math.min(...rows.map(i=>i.minimum)))+' · '+f.minimum_date));
    }
    if(tab==='summary'){
     if(scope==='Proven'){
      const projects=[];
      for(let start=0;;){
       const {data,error,count}=await db.from('ps_ops_verified').select('*',{count:'exact'}).order('id').range(start,start+499);
       if(error||!data||(!Number.isInteger(count)&&data.length))throw Error('No se pudo verificar la cantidad de obras');
       projects.push(...data);start+=data.length;
       if(start===(count??0))break;
       if(!data.length||start>count)throw Error('Lectura incompleta de obras');
      }
      if(new Set(projects.map(x=>x.id)).size!==projects.length)throw Error('Identificador repetido');
      const overview=box(body,'Obras · importes documentados');
      table(overview,['Proyecto','Contrato vigente','Cobrado aplicado','Por cobrar','Reserva','Margen'],projects.map(x=>[x.name,cash(x.contract_value),cash(x.collected),cash(x.outstanding),x.ready?cash(x.reserve):'Pendiente',x.margin==null?'Pendiente':(100*x.margin).toFixed(1)+'%']));
      button(overview,'Ver soportes y costos',()=>go('projects'));button(overview,'Facturación',()=>go('ar'));
     }
     el(body,'p','Capital de trabajo, DSCR y efectivo bancario firme pendientes de conciliación. Las obligaciones sin incorporar al plan se revisan en Fuentes.');
     button(body,'Ver fuentes y compromisos pendientes',()=>go('sources'));
    }
    if(tab==='weekly'){
     const h=box(body,'Flujo móvil · hasta 13 semanas');
     table(h,['Desde','Hasta','Inicio','Neto real','Entradas previstas','Salidas previstas','Cierre','Protegido','Libre','Mínimo libre','Δ original'],rows.map((x,i)=>[x.first_day,x.last_day,...['starting','realized','incoming','outgoing','ending','reserved','free','minimum'].map(k=>weeklyCell(x,k)),x.ending==null||f.approved?.weeks?.[i]?.ending==null?'Pendiente':cash(x.ending-f.approved.weeks[i].ending)]));
     if(!items.length&&!actual.length)el(h,'p','Sin movimientos ni partidas del plan en este período. Los saldos bancarios no se han conciliado.');
     el(h,'p','El escenario confirmado excluye entradas probables. El conservador omite los cobros futuros. Todas las salidas previstas siguen vigentes. El menor saldo corresponde al cierre del día.');
     if(f.opening!=null)button(h,'Guardar versión aprobada',async e=>{
      if(!confirm('¿Guardar esta proyección como versión aprobada? La primera queda como base.'))return;
      await save({kind:'snapshot',category:scenario,due:week,title:'Proyección '+week,amount:0,ref:crypto.randomUUID(),payload:{cut:cut||'full',weeks:rows,items,actual}},e.target)
     });
    }
    if(tab==='weekly'||tab==='fixed'){
     const list=box(body,tab==='fixed'?'Obligaciones y aplicaciones':'Desglose de la proyección');
     el(list,'p','Las partidas vencidas pasan una vez a la semana inicial. Las reservas deben cubrir solo importes adicionales a los compromisos. Los movimientos ya reflejados en apertura no se vuelven a registrar.');
     table(list,['Fecha','Concepto','Tipo','Clase','Estado','Original','Pendiente','Referencia'],items.map(i=>[i.day,i.title,kinds[i.kind],i.category,i.day<NY()?'Fecha pasada':({likely:'Probable',possible:'Sin compromiso',confirmed:'Confirmado'})[i.probability],cash(i.planned),cash(i.amount),i.ref]));
     table(list,['Fecha real','Movimiento','Tipo','Importe','Referencia'],actual.map(i=>[i.due,i.title,kinds[i.kind],cash(i.amount),i.ref]));
     const actions=el(body,'div',null,'psnav'),edit=el(body,'div');
     if(scope==='Proven'){
      button(actions,'Vincular fuente',async()=>{
       edit.replaceChildren();const form=el(edit,'form',null,'psbox');
       const all=async(name,key='id')=>{
        let out=[];
        for(let i=0;;i+=500){const page=await read(db.from(name).select('*').order(key).range(i,i+499));out.push(...page);if(page.length<500)return out}
       };
       try{
        const [ps,ar,ap,fixed,current]=await Promise.all(['ps_ops_verified','ps_ops_ar','payables','fixed_costs','ps_fin_current'].map(n=>all(n)));
        if(!form.isConnected||generation!==seq)return;
        const known=new Set(current.filter(x=>x.entity==='Proven').map(x=>x.ref)),choices=[];
        function add(source,x,row){
         const ref=source+'/'+x.id;
         if(known.has(ref)||!(row.amount>0))return;
         choices.push({...row,ref,payload:{source,id:x.id},project_id:row.project_id||x.project_id||null});
        }
        for(const x of ps)if(x.ready)add('project',x,{project_id:x.id,kind:'reserve',category:'Terminación',amount:x.reserve,title:x.name,due:week});
        for(const x of ar)if(ps.some(p=>p.id===x.project_id&&p.ar_ok&&!p.blocked))add('invoice',x,{kind:'income',probability:'likely',category:'Factura',title:'Factura '+x.number,amount:x.balance,due:x.due_on});
        for(const x of ap)if(!x.settled_on&&x.paid!=null)add('payable',x,{kind:'out',category:'Operación',title:x.payee,amount:(x.amount-x.paid).toFixed(2)});
        for(const x of fixed)if(x.active&&['weekly','biweekly','monthly','quarterly','yearly','once'].includes(x.cadence))add('fixed',x,{kind:'fixed',fixed_id:x.id,category:'Fijos',title:x.title,amount:x.amount,cadence:x.cadence});
        if(!choices.length){el(form,'p','Sin saldos nuevos elegibles. Revisa las obras sin validar y las fuentes pendientes.');return}
        el(form,'p','Se guarda una previsión vinculada. Revisa cambios en la fuente antes de aplicar pagos. Descuenta de la reserva los compromisos ya incluidos.');
        const pick=input(form,'Origen','',0,Object.fromEntries(choices.map((v,i)=>[i,kinds[v.kind]+' · '+v.title+' · '+cash(v.amount)+' '+(v.cadence||'')])));
        const day=input(form,'Fecha o primer vencimiento','date',''),value=input(form,'Importe adicional','number','');
        day.required=value.required=true;value.step='.01';value.min='.01';
        pick.onchange=()=>{const x=choices[pick.value];day.value=x.due||'';value.max=x.amount;value.value=x.kind==='reserve'?'':x.amount};pick.onchange();
        const submit=el(form,'button','Vincular al plan');submit.type='submit';
        form.onsubmit=e=>{e.preventDefault();if(generation===seq&&confirm('¿Confirmas la fecha y que el importe no está incluido en otra partida?'))save({...choices[pick.value],amount:value.value,due:day.value},submit)}
       }catch{el(form,'p','No se pudieron verificar todas las fuentes. Actualiza antes de vincular.')}
      })
     }
     button(actions,'Nueva partida',()=>editor(edit,items));
     if(items.length)button(actions,'Aplicar pago o cobro',()=>editor(edit,items,true));
     button(actions,'Historial y correcciones',()=>go('history'));
    }
    if(tab==='history'){
     const records=[];
     for(let start=0;;start+=500){
      let part=await read(db.from('ps_fin_plan').select('*').eq('entity',scope).order('created_at',{ascending:false}).order('id').range(start,start+499));
      records.push(...part);if(part.length<500)break
     }
     const seen=new Set();
     for(let v of records){
      let d=el(body,'details',null,'psbox');el(d,'summary',v.title+' · '+kinds[v.kind]+' · v'+v.revision+' · '+new Date(v.created_at).toLocaleString('es-US',{timeZone:'America/New_York'}));
      el(d,'p',[v.due,v.ref,v.category,cash(v.amount),v.reason,v.active?'Activa':'Inactiva'].filter(Boolean).join(' · '));
      if(v.payload?.weeks)table(d,['Semana','Cierre','Libre'],v.payload.weeks.map(x=>[x.first_day,cash(x.ending),cash(x.free)]));
      if(v.kind==='paid'&&v.parent&&!records.some(a=>a.payload?.payment===v.id))button(d,'Registrar reversión',e=>{
       const ref=prompt('Referencia única del soporte de reversión');
       if(ref?.trim()&&confirm('¿Registrar reversión completa por '+cash(v.amount)+' con fecha de hoy?'))save({kind:'reversal',parent:v.parent,occurrence:v.occurrence,due:NY(),category:v.category,amount:v.amount,ref:ref.trim(),title:'Reversión '+v.ref,payload:{payment:v.id}},e.target)
      });
      if(!seen.has(v.id)&&['income','out','reserve','opening','fixed'].includes(v.kind)){
       const amount=input(d,'Importe revisado','number',v.amount);amount.step='.01';
       const reason=input(d,'Justificación y soporte','text','');
       const ends=v.kind==='fixed'?input(d,'Finaliza el','date',v.ends):null;
       button(d,'Guardar revisión',e=>{
        if(!reason.value.trim()||!amount.value||!amount.checkValidity())return reason.focus();
        const {author,created_at,...payload}=v;
        save({...payload,revision:v.revision+1,reason:reason.value,amount:amount.value,ends:ends?.value||null},e.target)
       });
      }
      seen.add(v.id)
     }
     if(!records.length)el(body,'p','Sin versiones guardadas para este ámbito.');
    }
   }
   if(generation!==seq||!root.isConnected)return;
   if(quiet&&panel.querySelector('form,details[open]'))return;
   panel.replaceChildren(body);lastKey=signature;lastDate=new Date().toLocaleString('es-US',{timeZone:'America/New_York'});
   status.textContent='Lectura del portal · '+lastDate+' NY · F1.1 · Integridad 4';
  }catch(err){
   if(generation!==seq)return;
   if(err.code==='42501'||err.code==='PGRST301'||err.code==='PGRST303'){panel.replaceChildren();lastKey=''}
   status.textContent='Fuente no disponible. '+(lastKey===signature?'Última lectura válida '+lastDate+' NY.':'No hay cifras verificadas.')+' Vuelve a actualizar.';
  }
 }
 async function save(row,b){
  b.disabled=true;
  try{await read(db.from('ps_fin_plan').insert({...row,entity:scope}).select('id,revision').single());await go(tab)}
  catch(e){b.disabled=false;el(b.parentElement,'p','No se confirmó el registro. Revisa la referencia, el saldo y la versión antes de reintentar. '+(e.code||''))}
 }
 function editor(host,items,apply=false){
  host.replaceChildren();const form=el(host,'form',null,'psbox'),fields=grid(form);
  const item=apply?input(fields,'Partida','',0,Object.fromEntries(items.map((x,i)=>[i,x.day+' · '+x.title+' · '+cash(x.amount)]))):null;
  const type=input(fields,'Tipo','',null,apply?{}:Object.fromEntries(['opening','income','out','reserve','fixed','received','paid','transfer'].map(k=>[k,kinds[k]])));
  const extra=el(form,'div',null,'psgrid');
  const title=input(fields,'Concepto','text',''),date=input(fields,'Fecha','date',NY()),amount=input(fields,'Importe USD','number',''),ref=input(fields,'Referencia única de respaldo','text','');
  for(const c of [title,date,amount,ref])c.required=true;
  amount.step='.01';
  function choose(){const v=items[item.value];type.replaceChildren();
   for(let k of v.kind==='income'?['received']:v.kind==='reserve'?['released']:['paid','rejected','reversal'])type.add(new Option(kinds[k],k));
   title.value=v.title;amount.value=v.amount;render()}
  function render(){
   extra.replaceChildren();let k=type.value;
   const named=(key,...args)=>{let e=input(extra,...args);e.name=key;return e};
   if(!apply){let choices=cats[k]||cats.out;named('category','Categoría','',null,Object.fromEntries(choices.map(x=>[x,x])))}
   if(k==='opening'){date.value=week;named('account_ref','ID estable de cuenta sin número bancario','text','').required=true}
   if(k==='income')named('probability','Certeza','',null,{confirmed:'Confirmado',likely:'Probable',possible:'Sin compromiso'});
   if(k==='fixed'){named('cadence','Frecuencia','',null,{once:'Única',weekly:'Semanal',biweekly:'Cada 14 días',monthly:'Mensual',quarterly:'Trimestral',yearly:'Anual'});named('ends','Finalización opcional','date','');named('autopay','Automático','',null,{false:'No',true:'Sí'})}
  }
  if(item){item.onchange=choose;choose()}else render();type.onchange=render;
  el(form,'p','Solo registra importes documentados. Para liquidar una previsión usa Aplicar pago o cobro. No ejecuta transferencias.');
  const submit=el(form,'button','Confirmar registro');submit.type='submit';
  form.onsubmit=e=>{e.preventDefault();if(!confirm('¿Guardar en '+scope+' esta partida documentada?'))return;
   const row={kind:type.value,due:date.value,title:title.value.trim(),amount:amount.value,ref:ref.value.trim(),...Object.fromEntries(new FormData(form))};
   if(!row.ends)delete row.ends;
   if(item){const v=items[item.value];Object.assign(row,{category:v.category,parent:v.id,occurrence:v.day})}
   save(row,submit)
  }
 }
 await go(tab);
 const timer=setInterval(()=>{if(!root.isConnected){clearInterval(timer);return}if(!document.hidden&&['summary','weekly','fixed'].includes(tab)&&!panel.querySelector('form,details[open]'))go(tab,true)},60000);
}
window.PSCFO={mount,open:key=>open(key),version:'F1.1'};
})();
