// PS-CFO F1. Read-only director views. No provider credentials, banking IDs or raw evidence in exports.
(function(){
  'use strict';
  const pending='Sin verificar';
  const scopes=['Proven','Ana','Juliana','Hogar','Miguel','Independiente'];
  const el=(tag,text,cls)=>{
    const node=document.createElement(tag);
    if(cls) node.className=cls;
    if(text!=null) node.textContent=String(text);
    return node;
  };
  const line=(parent,label,value)=>parent.append(el('p',label+' · '+(value??pending)));
  const box=(parent,title,cls='psbox')=>{
    const node=el('section',null,cls);
    node.append(el('h3',title));
    parent.append(node);
    return node;
  };
  const day=(instant=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(instant);
  const num=n=>n!==null && n!=='' && Number.isFinite(Number(n)) ? Number(n) : null;
  function usd(n,c='USD') {
    if(num(n)==null || !/^[A-Z]{3}$/.test(c)) return pending;
    return new Intl.NumberFormat('es-US',{style:'currency',currency:c}).format(Number(n));
  }
  const yesNo=v=>v==null?pending:v?'Sí':'No';
  const pct=n=>num(n)==null?pending:Number(n).toFixed(2)+' %';
  const latest=(list,key)=>{
    const map=new Map();
    list.forEach(r=>{if((map.get(r[key])?.revision||0)<r.revision) map.set(r[key],r);});
    return Array.from(map.values());
  };
  async function allowed(db) {
    const r=await db.rpc('ps_fin_allowed');
    return !r.error && r.data===true;
  }
  async function load(db,name,columns,keys,filter=x=>x) {
    return window.API.financePages(()=>{
      let q=filter(db.from(name).select(columns,{count:'exact'}));
      for(const k of keys) q=q.order(k);
      return q;
    },r=>JSON.stringify(keys.map(k=>r[k])));
  }
  async function scopeAccounts(db,area) {
    return load(db,'ps_fin_accounts','id,institution,holder,product,currency,entity',['id'],q=>q.eq('entity',area));
  }
  async function byAccount(db,accounts,name,fields,keys) {
    const rows=[];
    for(let i=0;i<accounts.length;i+=50) {
      const ids=accounts.slice(i,i+50).map(a=>a.id);
      rows.push(...await load(db,name,fields,keys,q=>q.in('account',ids)));
    }
    return rows;
  }
  function scenario(balance,payment,limit) {
    if(num(balance)==null || !/^\d+(\.\d{1,2})?$/.test(payment) || Number(payment)>Number(balance)) return null;
    const after=(Math.round(Number(balance)*100)-Math.round(Number(payment)*100))/100;
    return {after,use:num(limit)>0 ? 100*after/Number(limit) : null};
  }
  function debtView(grid,accounts,debts) {
    const current=latest(debts,'account');
    const alerts=[];
    for(const d of current) {
      const a=accounts.find(r=>r.id===d.account);
      const money=n=>usd(n,a.currency);
      const b=box(grid,a.institution+' · '+a.product);
      line(b,'Titular',a.holder);
      line(b,'Corte de datos',d.as_of);
      line(b,'Saldo actual / de corte',money(d.balance)+' / '+money(d.statement_balance));
      line(b,'Límite / crédito disponible',money(d.credit_limit)+' / '+money(d.available_credit));
      line(b,'Utilización',pct(num(d.credit_limit)>0&&num(d.balance)!=null?100*d.balance/d.credit_limit:null));
      line(b,'APR / promocional',pct(d.apr)+' / '+pct(d.promo_apr));
      line(b,'Fin de promoción',d.promo_end);
      line(b,'Mínimo / vencimiento',money(d.minimum)+' / '+(d.due||pending));
      line(b,'Vencido',money(d.overdue));
      line(b,'Autopay / rechazo',yesNo(d.autopay)+' / '+yesNo(d.rejected));
      const source=accounts.find(x=>x.id===d.funding);
      line(b,'Fuente de pago',source?source.institution+' · '+source.product:pending);
      line(b,'Intereses / comisiones',money(d.interest)+' / '+money(d.fees));
      line(b,'Costo financiero informado',num(d.interest)!=null && num(d.fees)!=null?money(Number(d.interest)+Number(d.fees)):pending);
      line(b,'Garantía documentada',d.guarantees? 'Ver registro autorizado':pending);
      const issue=[];
      if(num(d.overdue)>0) issue.push('Saldo vencido');
      if(d.rejected) issue.push('Pago rechazado');
      if(d.due && d.due<=day() && num(d.minimum)>0) issue.push('Verificar pago del mínimo');
      if(d.promo_end && d.promo_end<=day()) issue.push('Revisar fin de promoción');
      if(num(d.balance)!=null && num(d.credit_limit)>0 && Number(d.balance)>=Number(d.credit_limit)) issue.push('Límite alcanzado');
      if(!d.due || num(d.balance)==null || num(d.minimum)==null) issue.push('Datos incompletos');
      if(issue.length) { line(b,'Revisión',issue.join(' · '));alerts.push(d.account); }
      if(num(d.balance)>0) {
        const input=el('input'), result=el('output'), label=el('label','Simular pago a capital · '+a.currency+' ');
        input.type='number';input.min='0';input.max=String(d.balance);input.step='0.01';input.inputMode='decimal';
        result.setAttribute('aria-live','polite');
        input.addEventListener('input',()=>{
          const r=scenario(d.balance,input.value,d.credit_limit);
          result.textContent=r?'Saldo estimado '+money(r.after)+' · Utilización '+pct(r.use):'Indica un pago entre cero y el saldo.';
        });
        label.append(input);b.append(label,result,el('small','Simulación local sin intereses nuevos, comisiones, aplicación bancaria ni cambios en caja o reservas.'));
      }
      const history=el('details');
      history.append(el('summary','Historial de cortes'));
      debts.filter(x=>x.account===d.account).sort((x,y)=>y.revision-x.revision).forEach(x=>line(history,x.as_of+' · v'+x.revision,money(x.balance)));
      b.append(history);
    }
    return [['products',current.length],['alerts',alerts.length]];
  }
  function bankView(grid,accounts,rows) {
    const effects=window.PSEffects(rows);
    const needs=x=>x.reconciliation!=='excluded'&&(x.reconciliation==='review'||!x.classification||(['card_payment','card_credit','transfer_out','transfer_in','refund'].includes(x.classification)&&!effects.has(x)));
    const exceptions=rows.filter(needs);
    const posted=rows.filter(x=>x.status==='posted');
    const pendingRows=rows.filter(x=>x.status==='pending');
    const b=box(grid,'Bandeja de revisión');
    line(b,'Contabilizados',posted.length);line(b,'Pendientes',pendingRows.length);
    line(b,'Por revisar o clasificar',exceptions.length);
    line(b,'Última captura visible',rows.reduce((d,r)=>!d||r.captured_at>d?r.captured_at:d,null));
    b.append(el('small','Los pendientes no acreditan fondos. La captura no certifica una sincronización bancaria completa.'));
    for(const a of accounts){
      const list=rows.filter(r=>r.account===a.id);
      const section=box(grid,a.institution+' · '+a.product);
      if(!list.length) {section.append(el('p','Sin movimientos verificados.'));continue;}
      const flag=el('input');flag.type='checkbox';
      const label=el('label','Solo excepciones ');label.append(flag);
      const body=el('div');section.append(label,body);
      function show(i) {
        body.replaceChildren();
        const visible=flag.checked?list.filter(needs):list;
        const nav=el('div');
        for(const [k,text] of [[-1,'Anterior'],[1,'Siguiente']]){
          const button=el('button',text);button.type='button';
          button.disabled=k<0?!i:(i+1)*25>=visible.length;
          button.addEventListener('click',()=>show(i+k));nav.append(button);
        }
        line(body,'Registros',visible.length);body.append(nav);
        visible.slice(i*25,i*25+25).forEach(x=>line(body,(x.posted||x.occurred)+' · '+x.status,
          [usd(x.amount,x.currency),x.classification||'Sin categoría',x.reconciliation,'v'+x.version,effects.has(x)?'Costo asociado '+usd(effects.get(x).cost/100,x.currency)+(effects.get(x).liability?' · Cambio en pasivo '+usd(effects.get(x).liability/100,x.currency):''):needs(x)?'Revisar soporte':''].join(' · ')));
      }
      list.sort((x,y)=>(y.posted||y.occurred).localeCompare(x.posted||x.occurred));
      flag.addEventListener('change',()=>show(0));show(0);
    }
    return [['posted',posted.length],['pending',pendingRows.length],['review',exceptions.length]];
  }
  function familyView(grid,plan) {
    const b=box(grid,'Movimientos de la entidad seleccionada');
    b.append(el('small','Solo eventos del plan activo. Las transferencias se muestran aparte y no son ingresos ni gastos consolidados.'));
    const totals=[];
    for(const [kind,title] of [['received','Recibido'],['paid','Pagado'],['reversal','Reversión'],['transfer','Transferencia']]) {
      const items=plan.filter(x=>x.kind===kind).sort((x,y)=>y.due.localeCompare(x.due));
      if(!items.length)continue;
      const list=el('details');
      list.append(el('summary',title+' · '+items.length+' registros'));
      items.forEach(r=>line(list,r.due+' · '+r.title,usd(r.amount)));
      b.append(list);totals.push([kind,items.length]);
    }
    return totals;
  }
  async function sourcesView(grid,db,area) {
    const master=latest(await load(db,'ps_fin_master','obligation_id,revision,entity,concept,overdue,active_project,source_version,received_at',['obligation_id','revision']),'obligation_id')
      .filter(m=>m.entity===area);
    const totals=[];
    const b=box(grid,'Obligaciones · Maestro versionado');
    if(master.length)totals.push(['master',master.length]);
    else b.append(el('p','Sin versiones verificadas para esta entidad.'));
    for(const r of master)line(b,r.concept+' · v'+r.revision,'Vencido '+usd(r.overdue)+' · Obra activa '+yesNo(r.active_project)+' · '+r.source_version+' · '+r.received_at);
    if(area!=='Proven')return totals;
    const [fixed,payables]=await Promise.all([
      load(db,'fixed_costs','id,title,amount,cadence,due_day,active',['id']),
      load(db,'payables','id,project_id,payee,amount,paid,settled_on',['id'])
    ]);
    const f=box(grid,'Gastos fijos originales'),p=box(grid,'Cuentas por pagar');
    f.append(el('small','Referencia sin sumar al plan. Revisar la titularidad y vincular antes de proyectar.'));
    if(!fixed.length)f.append(el('p','Sin registros visibles.'));
    else totals.push(['fixed',fixed.length]);
    fixed.forEach(x=>line(f,x.title,[usd(x.amount),x.cadence||pending,'día '+(x.due_day||pending),x.active?'Activo':'Inactivo'].join(' · ')));
    if(!payables.length)p.append(el('p','Sin registros visibles.'));
    else totals.push(['payables',payables.length]);
    payables.forEach(x=>{
      const balance=num(x.amount)!=null&&num(x.paid)!=null?Math.round((x.amount-x.paid)*100)/100:null;
      line(p,x.payee,'Importe '+usd(x.amount)+' · Aplicado '+usd(x.paid)+' · Saldo '+usd(balance)+
        (balance<0 || (x.settled_on && balance!==0)?' · Revisar saldo':''));
    });
    return totals;
  }
  const generations=new WeakMap();
  window.PSDetails=async function(root,db,tab,area) {
    const key={};generations.set(root,key);
    root.replaceChildren(el('p','Comprobando acceso…'));
    const grid=el('div',null,'psgrid');
    try {
      if(!scopes.includes(area)||!['bank','debt','sources','family'].includes(tab)||!await allowed(db)) throw new Error();
      let totals=[];
      if(tab==='sources') totals=await sourcesView(grid,db,area);
      else if(tab==='family') {
        const plan=await load(db,'ps_fin_current','id,kind,due,title,amount',['id'],q=>q.eq('entity',area).eq('active',true).in('kind',['received','paid','reversal','transfer']));
        totals=familyView(grid,plan);
      } else {
        const accounts=await scopeAccounts(db,area);
        if(tab==='bank') {
          const rows=await byAccount(db,accounts,'ps_fin_latest','account,transaction_id,version,original_id,status,posted,occurred,amount,currency,classification,reconciliation,captured_at',['account','transaction_id']);
          if(accounts.length)totals=bankView(grid,accounts,rows);
        } else {
          const rows=await byAccount(db,accounts,'ps_fin_debt','account,revision,as_of,balance,statement_balance,credit_limit,available_credit,apr,promo_apr,promo_end,minimum,due,overdue,autopay,funding,interest,fees,rejected,guarantees',['account','revision']);
          if(rows.length) totals=debtView(grid,accounts,rows);
        }
      }
      if(generations.get(root)!==key)return;
      const stamp=new Date().toISOString();
      const header=el('div',null,'psbox');
      line(header,area+' · Consulta UTC',stamp);
      if(!totals.length)header.append(el('p','Sin datos verificables para esta sección. No asumir saldo cero.'));
      else {
        // Export only fixed labels and aggregate record counts. Recheck current permission.
        const button=el('button','Exportar conteos CSV');button.type='button';
        button.addEventListener('click',async()=>{
          button.disabled=true;
          try {
            if(!await allowed(db)||generations.get(root)!==key||!root.isConnected) throw new Error();
            const csv=['tab,scope,as_of_utc,metric,records',...totals.map(([k,v])=>[tab,area,stamp,k,v].join(','))].join('\r\n');
            const a=el('a');
            a.download='control-'+tab+'-'+day()+'.csv';
            a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
            a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
          } catch {if(generations.get(root)===key)root.replaceChildren(el('p','Exportación no disponible. Vuelve a comprobar el acceso.'));}
          finally{button.disabled=false;}
        });
        header.append(button);
      }
      root.replaceChildren(header,grid);
    } catch {
      if(generations.get(root)===key)root.replaceChildren(el('p','Sin acceso verificado o fuente incompleta. No se calcularon saldos.'));
    }
  };
})();
