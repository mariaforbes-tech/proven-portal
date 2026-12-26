/* PS-CFO F1 | Operación. Sin pagos, correos ni cambios a documentos históricos. */
(() => {
  const el=(tag,content,cls)=>{const n=document.createElement(tag);if(content!=null)n.textContent=content;if(cls)n.className=cls;return n}
  const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
  const money=v=>v==null?'Sin verificar':usd.format(v)
  const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date())
  const get=async(db,name,cols='*',pid=null,key='id')=>{
    const rows=[]
    for(let start=0;;start+=500){
      let q=db.from(name).select(cols).order(key).range(start,start+499)
      if(pid)q=q.eq('project_id',pid)
      const {data,error}=await q
      if(error)throw error
      rows.push(...data)
      if(data.length<500)return rows
    }
  }
  function field(form,title,name,options=null,type='text',val=''){
    const l=el('label',title),input=el(options?'select':'input')
    if(options){
      input.append(new Option('Seleccionar',''))
      for(const [v,label] of options)input.append(new Option(label,v))
    }else{
      input.type=type
      if(type==='number'){input.step='0.01';input.min='0'}
      if(type==='date')input.max=today()
      if(type==='text'){input.maxLength=250;input.minLength=3}
    }
    input.required=true;input.name=name;input.value=val
    input.style.cssText='display:block;max-width:100%;width:100%;padding:8px;margin:4px 0 10px;box-sizing:border-box'
    l.append(input);form.append(l);return input
  }
  const box=(parent,title)=>{const b=el('section',null,'psbox');b.style.overflowWrap='anywhere';b.append(el('h3',title));parent.append(b);return b}
  const detail=(b,summary)=>{const d=el('details');d.append(el('summary',summary));b.append(d);return d}
  const line=(b,v)=>b.append(el('p',v))
  const mapChoices=(arr,fn)=>arr.map(r=>[r.id,fn(r)+' · '+r.id.slice(0,8)])
  const tabs={
    ar:{contract:'Vincular contrato validado',approval:'Validar aprobación documentada',apply:'Aplicar cobro conciliado',credit:'Crédito a factura',debit:'Ajuste de cargo a factura'},
    projects:{selected:'Material seleccionado',approved:'Selección aprobada',other_accrual:'Devengo no material ni jornada',other_paid:'Pago de otro devengo',order:'Orden aprobada adicional',received:'Recepción',receipt:'Vincular soporte',accrue:'Devengo adicional',pay:'Aplicar gasto existente',return:'Devolución',refund:'Reembolso recibido',installed:'Instalación'},
    labor:{group:'Aplicar gasto de nómina a jornada',debt_adjust:'Ajuste histórico autorizado, sin movimiento de caja'}
  }
  window.PSOps=async function(root,db,tab){
    const holder=el('div')
    const projects=await get(db,'ps_ops_verified')
    projects.sort((a,b)=>a.name.localeCompare(b.name))
    if(!projects.length){line(root,'No se encontraron obras accesibles.');return}
    const picker=field(holder,'Obra','project',projects.map(r=>[r.id,r.name+' · '+r.id.slice(0,8)]))
    picker.value=projects.find(p=>p.id===root.dataset.opsProject)?.id||''
    const area=el('div'),status=el('p')
    status.setAttribute('role','status');holder.append(status,area)
    root.replaceChildren(holder)
    let token=0
    async function display(){
      const my=++token, pid=picker.value
      root.dataset.opsProject=pid
      area.replaceChildren()
      if(!pid){status.textContent='Elige una obra para ver sus fuentes y registrar evidencias.';return}
      status.textContent='Consultando fuentes…'
      const page=el('div')
      const scoped=(t,cols)=>get(db,t,cols,pid)
      const ops=Object.assign({},tabs[tab],{exception:'Registrar discrepancia'})
      const labor=tab==='labor',ar=tab==='ar'
      const [rows,entries,docs,collections,expenses,people,debts,rates,payments,trackers,shifts,mats,arRows]=await Promise.all([
        get(db,'ps_ops_verified','*',null).then(x=>x.filter(r=>r.id===pid)),
        scoped('ps_ops_entries'),
        ar?scoped('documents','id,kind,number,total,status,issued_on,due_on'):[],
        ar?scoped('client_payments','id,label,amount,paid_on,due_on'):[],
        ar?[]:scoped('expenses','id,spent_on,amount,category,vendor,memo'),
        labor?get(db,'profiles','id,full_name'):[],
        labor?get(db,'worker_debts','id,payee,balance,settled_on'):[],
        labor?get(db,'worker_rates','worker_id,rate_amount,rate_unit,effective_on',null,'worker_id'):[],
        labor?get(db,'payments','id,worker_id,amount,paid_on,method'):[],
        tab==='projects'?db.from('tracker_reconciliation').select('observed_on,tracker_paid,supabase_paid,status').eq('project_id',pid).order('observed_on',{ascending:false}).limit(30).then(({data,error})=>{if(error)throw error;return data}):[],
        labor?scoped('ps_ops_shifts'):[],tab==='projects'?scoped('ps_ops_materials'):[],ar?scoped('ps_ops_ar'):[]
      ])
      if(my!==token)return
      const p=rows[0];if(!p)throw new Error('Obra no accesible')
      status.textContent='Consulta en vivo · '+new Date().toLocaleString('es-US',{timeZone:'America/New_York'})+' NY'
      const person=id=>people.find(x=>x.id===id)?.full_name||id.slice(0,8)
      const sTitle=s=>person(s.worker_id)+' · '+s.work_date+' · saldo '+money(s.balance)
      const mTitle=m=>m.title+' · '+(m.bought?'comprado':'por comprar')
      const docTitle=d=>d.kind+' #'+d.number+' · '+d.status+' · '+money(d.total)
      const cTitle=c=>(c.paid_on||c.due_on||'Sin fecha')+' · '+c.label+' · '+money(c.amount)
      if(!p.ready)line(page,'Cifras parciales de registros vinculados. Conciliar antes de decidir gastos, cobros o reservas.')
      for(const e of p.evidence||[])line(page,e.day+' · '+e.text+' · '+e.source);
      if(p.work_plan){
        line(page,'Plan · '+p.work_plan.source_ref+' · '+p.work_plan.observed+' · Objetivo '+(p.work_plan.target_day||'sin fecha'));
        for(const a of p.work_plan.assignments)line(page,a.day+' · '+a.owner+' · '+a.work);
      }
      if(p.blocked)line(page,'Conciliación pendiente. Los documentos se muestran como referencia y no generan una orden de cobro.');
      if(labor)line(page,'Sin coincidencia por día, obra y trabajador · marcaciones '+p.attendance_unlinked+' · jornadas '+p.labor_unlinked+'. Revisar antes de crear otro registro.');
      const metrics=el('div',null,'psgrid');page.append(metrics)
      const labels=ar?{original:'Contrato vinculado',approved_changes:'Cambios aprobados',contract_value:'Contrato actualizado',billed:'Facturación neta',collected:'Cobros aplicados',residual:'Por facturar',outstanding:'Por cobrar',due:'Exigible',undated:'Sin fecha',future:'Futura',milestones:'Hitos sin pago informado'}:labor?{labor_cost:'Devengado',labor_paid:'Aplicado',labor_due:'Pendiente'}:
        {tracker_contract:'Contrato registrado en Projects',original:'Contrato validado',approved_changes:'Cambios aprobados',contract_value:'Valor vigente',allowance:'Allowance incluido',budget:'Presupuesto de costo',other_cost:'Otros costos devengados',other_paid:'Otros pagos vinculados',mat_accrued:'Material devengado',mat_paid:'Material pagado neto',committed:'Órdenes pendientes',materials_left:'Material sin contratar',subcontract_left:'Subcontratos por contratar',labor_left:'Mano de obra restante sin contratar',other_commitments:'Otros compromisos',incurred:'Costo incurrido vinculado',paid:'Costos pagados vinculados',unclassified:'Gastos por vincular',accrued_due:'Devengos impagos documentados',ctc:'Cost to Complete',eac:'Estimate at Completion',reserve:'Reserva estimada',margin:'Margen estimado',profit:'Utilidad al cierre',cash_flow:'Cobros aplicados menos pagos vinculados'}
      for(const [k,title] of Object.entries(labels)){
        const b=box(metrics,title)
        line(b,k==='margin'&&p[k]!=null?(100*p[k]).toFixed(2)+' %':money(p[k]))
      }
      if(ar){
        const b=box(page,'Documentos y aplicaciones')
        for(const d of docs)line(b,docTitle(d)+' · '+(d.issued_on||'Sin emisión'))
        for(const d of arRows)line(b,'Factura #'+d.number+' · '+d.aging+' · '+(d.due_on||'Sin fecha')+' · aplicada '+money(d.collected)+(p.ar_ok?' · saldo ':' · diferencia documental sin conciliar ')+money(d.balance))
        for(const c of collections)line(b,(c.paid_on?'Cobro informado · ':'Hito · ')+cTitle(c))
        line(b,'Los hitos no se suman a las facturas. Validar soporte de cobro antes de aplicar. Sin avisos automáticos.')
      }else if(labor){
        const b=box(page,'Jornadas por trabajador')
        for(const id of new Set(shifts.map(s=>s.worker_id))){
          const ss=shifts.filter(s=>s.worker_id===id)
          const d=detail(b,person(id)+' · pendiente '+money(ss.reduce((sum,s)=>sum+Number(s.balance),0)))
          for(const s of ss)line(d,sTitle(s)+' · devengado '+money(s.amount)+' · aplicado '+money(s.paid))
        }
        const d=detail(b,'Tarifas y registro de jornada')
        for(const r of rates)line(d,person(r.worker_id)+' · '+money(r.rate_amount)+' / '+r.rate_unit+' · desde '+r.effective_on)
        const form=el('form');d.append(form)
        field(form,'Trabajador','p_worker',rates.map(r=>[r.worker_id,person(r.worker_id)]))
        field(form,'Fecha','p_date',null,'date',today());field(form,'Cantidad','p_units',null,'number','1').min='0.01'
        field(form,'Unidad','p_unit',[['hour','Hora'],['day','Día'],['job','Trabajo']])
        field(form,'Descripción','p_description')
        save(form,'Registrar jornada',v=>db.rpc('register_official_labor_shift',{...v,p_project:pid}))
        const h=detail(b,'Deudas históricas de toda la empresa · no sumar a jornadas')
        const adj=await get(db,'ps_ops_entries','id,kind,amount,debt_id')
        for(const r of debts)line(h,r.payee+' · base '+money(r.balance)+' · ajustada '+money(r.balance==null?null:Number(r.balance)+adj.filter(e=>e.debt_id===r.id).reduce((s,e)=>s+Number(e.amount),0))+(r.settled_on?' · cierre informado '+r.settled_on:''))
        const log=detail(b,'Historial de nómina de toda la empresa · 50 cambios recientes')
        const changes=await db.from('ps_ops_labor_history').select('*').order('changed_at',{ascending:false}).limit(50)
        if(changes.error)throw changes.error
        for(const a of changes.data)line(log,a.changed_at+' · '+a.source+' · '+(a.actor||'Sistema')+' · '+JSON.stringify(a.before_value)+' → '+JSON.stringify(a.after_value))
        line(b,'Para repartir un desembolso existente, aplica una parte a cada jornada con referencias de línea distintas. Un ajuste de deuda no acredita pago.')
      }else{
        const b=box(page,'Materiales y Project Tracker')
        for(const m of mats){
          const d=detail(b,mTitle(m)+' · '+m.id.slice(0,8))
          line(d,'Selección '+(m.selected_on||'pendiente')+' · aprobación '+(m.approved_on||'pendiente')+' · estimado '+money(m.est_cost)+' · orden '+money(m.ordered)+' · recibido '+(m.received_on||'sin constancia')+' · devengado '+money(m.incurred)+' · pagado '+money(m.paid)+' · reembolso '+money(m.refunded)+' · soportes '+m.receipts+' · instalado '+(m.installed_on||'sin constancia'))
        }
        for(const r of trackers)line(b,r.observed_on+' · '+r.status+' · Tracker '+money(r.tracker_paid)+' · portal '+money(r.supabase_paid))
        const d=detail(b,'Actualizar estimación · versión '+(Number(p.revision||0)+1))
        line(d,'Indica únicamente saldos adicionales. Excluye órdenes registradas, costos incurridos y trabajo ya contratado de las tres partidas sin contratar. El allowance ya está incluido en el contrato.')
        const f=el('form');d.append(f)
        field(f,'Corte','as_of',null,'date',today())
        for(const k of ['budget','allowance','materials_left','labor_left','subcontract_left','other_commitments'])field(f,labels[k],k,null,'number',p[k]??'')
        field(f,'Soporte de estimación','evidence')
        field(f,'Validación','mode',[['partial','Parcial'],['certified','Conciliada y completa'],['final','Costo final conciliado']])
        save(f,'Guardar versión',({mode,...v})=>db.from('ps_ops_forecast').insert({...v,project_id:pid,revision:Number(p.revision||0)+1,certified:mode!=='partial',final_cost:mode==='final'}))
      }
      const section=box(page,'Registrar evidencia')
      const kind=field(section,'Operación','kind',Object.entries(ops)),f=el('form')
      section.append(f)
      kind.onchange=()=>{
        f.replaceChildren();const k=kind.value;if(!k)return
        if(k!=='exception'){
          if(ar){
            const type=k==='contract'?'contract':k==='approval'?'change_order':'invoice'
            field(f,'Documento','document_id',mapChoices(docs.filter(d=>d.kind===type&&['issued','signed','paid'].includes(d.status)),docTitle))
            if(k==='apply')field(f,'Cobro registrado','collection_id',mapChoices(collections.filter(c=>c.paid_on),cTitle))
          }else if(labor){
            if(k==='group'){
              field(f,'Jornada','shift_id',mapChoices(shifts.filter(s=>s.balance>0),sTitle))
              field(f,'Pago histórico vinculado (opcional)','payment_id',mapChoices(payments,r=>person(r.worker_id)+' · '+r.paid_on+' · '+r.method+' · '+money(r.amount))).required=false
            }else field(f,'Deuda histórica','debt_id',mapChoices(debts.filter(r=>!r.settled_on),r=>r.payee+' · '+money(r.balance)))
          }else if(k==='other_paid')field(f,'Devengo','origin',mapChoices(entries.filter(e=>e.kind==='other_accrual'),e=>e.evidence+' · '+money(e.amount)))
          else if(k!=='other_accrual')field(f,'Material','material_id',mapChoices(mats,mTitle))
          if(['pay','group','other_paid'].includes(k))field(f,'Gasto existente','expense_id',mapChoices(expenses.filter(e=>(e.category==='labor')===labor),e=>e.spent_on+' · '+e.vendor+' · '+money(e.amount)))
          if(!['receipt','received','installed','approved','selected'].includes(k)){
            const n=field(f,'Importe USD','amount',null,'number')
            if(k==='debt_adjust')n.removeAttribute('min')
          }
        }
        field(f,'Fecha del soporte o pago','occurred',null,'date',today())
        field(f,'Referencia única y motivo documentado','evidence')
        save(f,'Registrar sin mover dinero',v=>db.from('ps_ops_entries').insert({amount:0,...v,project_id:pid,kind:k,payment_id:v.payment_id||null}))
      }
      const ledger=detail(section,'Historial de evidencias y excepciones · '+entries.length)
      for(const e of entries.sort((a,b)=>b.logged.localeCompare(a.logged)))line(ledger,[e.occurred,ops[e.kind]||e.kind,e.evidence,money(e.amount),e.document_id,e.material_id,e.expense_id,e.shift_id,e.collection_id,e.author].filter(Boolean).join(' · '))
      function save(form,title,write){
        const button=el('button',title),note=el('p')
        note.setAttribute('role','status');form.append(button,note);button.type='submit'
        form.onsubmit=async ev=>{
          ev.preventDefault();if(button.disabled||my!==token)return
          button.disabled=true
          try{
            const {error}=await write(Object.fromEntries(new FormData(form)))
            if(error)throw error
            note.textContent='Registro aceptado. Actualizando…'
            if(my===token)await reload()
          }catch(err){note.textContent=err.message||'Registro sin confirmar. Consulta el historial antes de repetir.';button.disabled=false}
        }
      }
      if(my===token)area.replaceChildren(page)
    }
    async function reload(){try{await display()}catch(err){status.textContent='No fue posible verificar esta obra. '+err.message}}
    picker.onchange=reload;await reload()
  }
})()
