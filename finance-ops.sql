-- PS-CFO-20261226-001-F1. Run once after finance-core, in the same transaction.
-- Existing records remain authoritative. Evidence is additive and never posts cash.
create table public.ps_ops_entries(
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id),
 kind text not null check(kind in ('contract','approval','credit','debit','apply','order','received','receipt','accrue','pay','return','refund','installed','selected','approved','other_accrual','other_paid','group','debt_adjust','exception')),
 document_id uuid references public.documents(id),
 collection_id uuid references public.client_payments(id),
 material_id uuid references public.materials(id),
 expense_id uuid references public.expenses(id),
 shift_id uuid references public.labor_shifts(id),
 payment_id uuid references public.payments(id),
 origin uuid references public.ps_ops_entries(id),
 debt_id uuid references public.worker_debts(id),
 amount numeric(16,2) not null check(amount::text not in ('NaN','Infinity','-Infinity')),
 evidence text not null check(length(trim(evidence)) between 3 and 250),
 occurred date not null,
 author uuid not null default auth.uid(),
 logged timestamptz not null default clock_timestamp(),
 unique(project_id,kind,evidence),
 check(kind='debt_adjust' or amount>=0),
 check(kind not in ('apply','credit','debit','pay','other_paid','other_accrual','group','return','accrue','refund') or amount>0),
 check((kind='other_paid')=(origin is not null)),
 check((kind='apply')=(collection_id is not null)),
 check((kind in ('contract','approval','credit','debit','apply'))=(document_id is not null)),
 check((kind in ('order','received','receipt','accrue','pay','return','refund','installed','selected','approved'))=(material_id is not null)),
 check((kind in ('pay','group','other_paid'))=(expense_id is not null)),
 check((kind='group')=(shift_id is not null)),
 check((kind='debt_adjust')=(debt_id is not null)),
 check(payment_id is null or kind='group')
);
create unique index ps_ops_single_contract on public.ps_ops_entries(project_id) where kind='contract';
create unique index ps_ops_single_approval on public.ps_ops_entries(document_id) where kind='approval';
create unique index ps_ops_single_application on public.ps_ops_entries(document_id,collection_id) where kind='apply';
create unique index ps_ops_single_split on public.ps_ops_entries(expense_id,shift_id) where kind='group';
create unique index ps_ops_single_purchase on public.ps_ops_entries(expense_id,material_id) where kind='pay';
create index ps_ops_material on public.ps_ops_entries(material_id,kind);
-- Remaining work estimate excludes obligations already incurred and orders recorded in the ledger.
create table public.ps_ops_forecast(
 project_id uuid references public.projects(id), revision int check(revision>0), primary key(project_id,revision),
 as_of date not null, budget numeric(16,2) not null, allowance numeric(16,2) not null,
 labor_left numeric(16,2) not null, materials_left numeric(16,2) not null,
 subcontract_left numeric(16,2) not null, other_commitments numeric(16,2) not null,
 certified boolean not null default false, final_cost boolean not null default false,
 evidence text not null check(length(trim(evidence)) between 3 and 250),
 logged timestamptz not null default clock_timestamp(),author uuid not null default auth.uid(),
 check(least(budget,allowance,labor_left,materials_left,subcontract_left,other_commitments)>=0),
 check(greatest(budget,allowance,labor_left,materials_left,subcontract_left,other_commitments)<1e14),
 check(not final_cost or (certified and labor_left+materials_left+subcontract_left+other_commitments=0))
);
do $$ declare t text; begin
 foreach t in array array['ps_ops_entries','ps_ops_forecast'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select,insert on public.%I to authenticated',t);
 execute format('create policy director_read on public.%I for select to authenticated using(public.ps_fin_allowed())',t);
 execute format('create policy director_write on public.%I for insert to authenticated with check(public.ps_fin_allowed() and author=auth.uid())',t);
 end loop;
end $$;
create function public.ps_ops_validate() returns trigger language plpgsql set search_path='' as $$
declare d record; c record; e record; s record; bal numeric; used numeric;
begin
 if not public.ps_fin_allowed() then raise exception 'Se requiere dirección financiera'; end if;
 new.author:=auth.uid(); new.logged:=clock_timestamp();
 perform pg_advisory_xact_lock(hashtextextended(new.project_id::text,712));
 if tg_table_name='ps_ops_forecast' then
   if new.as_of>(now() at time zone 'America/New_York')::date or new.revision<>(select coalesce(max(revision),0)+1 from public.ps_ops_forecast where project_id=new.project_id) then raise exception 'Fecha futura o versión obsoleta'; end if;
   return new;
 end if;
 new.evidence:=trim(new.evidence);
 if new.occurred>(now() at time zone 'America/New_York')::date then raise exception 'Fecha futura'; end if;
 if new.document_id is not null then
   select * into d from public.documents where id=new.document_id and project_id=new.project_id;
   if not found or d.status not in ('issued','signed','paid') or d.total is null or d.kind<>(case new.kind when 'contract' then 'contract' when 'approval' then 'change_order' else 'invoice' end)::text then raise exception 'Documento sin emitir o incompatible'; end if;
   if new.kind in ('contract','approval') and new.amount<>d.total then raise exception 'El valor debe coincidir con el documento'; end if;
   if d.kind='invoice' then
     select d.total+coalesce(sum(case when kind='debit' then amount else -amount end),0) into bal from public.ps_ops_entries where document_id=d.id;
     if new.kind<>'debit' and new.amount>bal then raise exception 'Supera saldo de factura';end if;
   end if;
   if new.kind='apply' then
     select * into c from public.client_payments where id=new.collection_id and project_id=new.project_id;
     if not found or c.paid_on is null or c.amount is null or new.occurred<>c.paid_on or new.amount+(select coalesce(sum(amount),0) from public.ps_ops_entries where collection_id=c.id)>c.amount then raise exception 'Cobro insuficiente, no pagado o fecha incorrecta';end if;
   end if;
 end if;
 if new.material_id is not null then
   perform 1 from public.materials where id=new.material_id and project_id=new.project_id;
   if not found then raise exception 'Material ajeno al proyecto'; end if;
   if new.kind in ('return','refund') then
     select coalesce(sum(case when kind='return' then -amount when kind='accrue' then amount else 0 end),0),
     coalesce(sum(case when kind='refund' then -amount when kind='return' then amount else 0 end),0) into bal,used from public.ps_ops_entries where material_id=new.material_id;
     if (new.kind='return' and bal<new.amount) or (new.kind='refund' and (used<new.amount or new.amount>(select coalesce(sum(case when kind='pay' then amount when kind='refund' then -amount end),0) from public.ps_ops_entries where material_id=new.material_id))) then raise exception 'Devolución o reembolso excede el respaldo';end if;
   end if;
 end if;
 if new.origin is not null then
   select amount into bal from public.ps_ops_entries where id=new.origin and project_id=new.project_id and kind='other_accrual';
   if not found or new.amount+(select coalesce(sum(amount),0) from public.ps_ops_entries where origin=new.origin)>bal then raise exception 'Devengo ajeno o insuficiente'; end if;
 end if;
 if new.expense_id is not null then
   if new.kind='group' then
     select * into s from public.labor_shifts where id=new.shift_id and project_id=new.project_id for update;
     if not found or s.amount is null or new.amount+(select coalesce(sum(amount),0) from public.labor_disbursements where labor_shift_id=new.shift_id)+(select coalesce(sum(amount),0) from public.ps_ops_entries where shift_id=new.shift_id)>s.amount then raise exception 'Jornada ajena o saldo insuficiente'; end if;
     if new.payment_id is not null then
       select amount into bal from public.payments where id=new.payment_id and worker_id=s.worker_id and paid_on=new.occurred for update;
       if not found or bal is null or bal<new.amount+(select coalesce(sum(amount),0) from public.ps_ops_entries where payment_id=new.payment_id) then raise exception 'Pago incompatible';end if;
     end if;
   end if;
   select * into e from public.expenses where id=new.expense_id and project_id=new.project_id for update;
   if not found or e.amount is null or e.spent_on is distinct from new.occurred or (e.category='labor') is distinct from (new.kind='group') or exists(select from public.labor_disbursements where expense_id=e.id) or new.amount+(select coalesce(sum(amount),0) from public.ps_ops_entries where expense_id=e.id)>e.amount then raise exception 'Gasto no compatible, ya aplicado o insuficiente';end if;
 end if;
 if new.debt_id is not null then
   select balance into bal from public.worker_debts where id=new.debt_id and settled_on is null for update;
   if not found or bal is null or bal+new.amount+(select coalesce(sum(amount),0) from public.ps_ops_entries where debt_id=new.debt_id)<0 then raise exception 'Ajuste de deuda inválido';end if;
 end if;
 return new;
end $$;
create trigger ps_ops_check before insert on public.ps_ops_entries for each row execute function public.ps_ops_validate();
create trigger ps_ops_version before insert on public.ps_ops_forecast for each row execute function public.ps_ops_validate();
-- Additional cross-check for the existing one-to-one RPC. No existing triggers or constraints are removed.
create function public.ps_ops_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare due numeric;
begin
 select amount into due from public.labor_shifts where id=new.labor_shift_id for update;
 perform 1 from public.expenses where id=new.expense_id for update;
 if exists(select from public.ps_ops_entries where expense_id=new.expense_id) or new.amount+
 (select coalesce(sum(amount),0) from public.labor_disbursements where labor_shift_id=new.labor_shift_id and id<>new.id)+
 (select coalesce(sum(amount),0) from public.ps_ops_entries where shift_id=new.labor_shift_id)>due then raise exception 'Desembolso duplicado o superior a la jornada'; end if;
 return new;
end $$;
revoke all on function public.ps_ops_guard(),public.ps_ops_validate() from public,anon,authenticated;
create trigger ps_ops_disbursement_check before insert or update on public.labor_disbursements for each row execute function public.ps_ops_guard();
create view public.ps_ops_ar with(security_invoker=true) as
with a as (
 select d.project_id,d.id,d.number,d.issued_on,d.due_on,d.total,
 d.total+coalesce(sum(case e.kind when 'debit' then e.amount when 'credit' then -e.amount end),0) billed,
 coalesce(sum(e.amount) filter(where e.kind='apply'),0) collected
 from public.documents d left join public.ps_ops_entries e on e.document_id=d.id
 where public.ps_fin_allowed() and d.kind='invoice' and d.status in ('issued','signed','paid') group by d.id)
select a.*,billed-collected balance,case
 when billed is null or billed<collected then 'revisar'
 when billed=collected then 'cubierta' when due_on is null then 'sin fecha'
 when due_on<(now() at time zone 'America/New_York')::date then 'vencida'
 when due_on=(now() at time zone 'America/New_York')::date then 'hoy' else 'futura' end aging from a;
create view public.ps_ops_shifts with(security_invoker=true) as
select s.id,s.project_id,s.worker_id,s.work_date,s.amount,coalesce(a.paid,0) paid,s.amount-coalesce(a.paid,0) balance
from public.labor_shifts s left join (
 select sid,sum(amount) paid from (
 select labor_shift_id sid,amount from public.labor_disbursements
 union all select shift_id,amount from public.ps_ops_entries where kind='group') u group by sid) a on a.sid=s.id
where public.ps_fin_allowed();
create view public.ps_ops_materials with(security_invoker=true) as
select m.project_id,m.id,m.title,m.bought,m.est_cost,m.needed_by,
 max(e.occurred) filter(where e.kind='received') received_on,max(e.occurred) filter(where e.kind='installed') installed_on,
 max(e.occurred) filter(where e.kind='selected') selected_on,max(e.occurred) filter(where e.kind='approved') approved_on,
 sum(e.amount) filter(where e.kind='order') ordered,
 greatest(coalesce(sum(case e.kind when 'order' then e.amount when 'accrue' then -e.amount end),0),0) remaining,
 sum(case e.kind when 'accrue' then e.amount when 'return' then -e.amount end) incurred,
 sum(case e.kind when 'pay' then e.amount when 'refund' then -e.amount end) paid,
 sum(e.amount) filter(where e.kind='refund') refunded,
 count(*) filter(where e.kind='receipt') receipts
from public.materials m left join public.ps_ops_entries e on e.material_id=m.id where public.ps_fin_allowed() group by m.id;
create view public.ps_ops_projects with(security_invoker=true) as
with a as (
 select p.id,p.name,p.contract tracker_contract,
 (select sum(d.total) from public.documents d join public.ps_ops_entries e on e.document_id=d.id and e.kind='contract'
 where d.project_id=p.id and d.kind='contract' and d.status in ('issued','signed','paid') and e.amount=d.total) original,
 (select sum(d.total) from public.documents d where d.project_id=p.id and d.kind='change_order' and
 (d.status='signed' or (d.status='issued' and exists(select from public.ps_ops_entries e where e.document_id=d.id and e.kind='approval' and e.amount=d.total)))) approved_changes,
 ar.billed,ar.collected,ar.due,ar.outstanding,ar.undated,ar.future,o.other_cost,o.other_paid,
 m.committed,m.mat_due,m.mat_accrued,m.mat_paid,m.mat_cash,m.open_materials,
 w.labor_cost,w.labor_due,w.labor_paid,x.unclassified,
 f.budget,f.allowance,f.revision,f.as_of,f.logged checked_at,f.certified,f.final_cost,
 f.labor_left,f.materials_left,f.subcontract_left,f.other_commitments,
 (select sum(c.amount) from public.client_payments c where c.project_id=p.id and c.paid_on is null) milestones,
 (select sum(c.amount) from public.client_payments c where c.project_id=p.id and c.paid_on is not null) reported_receipts
 from public.projects p
 left join lateral (select * from public.ps_ops_forecast where project_id=p.id order by revision desc limit 1) f on true
 left join lateral (select sum(billed) billed,sum(collected) collected,sum(balance) outstanding,
 sum(balance) filter(where aging in ('hoy','vencida')) due,sum(balance) filter(where aging='sin fecha') undated,
 sum(balance) filter(where aging='futura') future from public.ps_ops_ar where project_id=p.id) ar on true
 left join lateral (select sum(remaining) committed,sum(incurred) mat_accrued,sum(paid) mat_paid,
 sum(greatest(incurred-coalesce(paid,0),0)) mat_due,
 sum(greatest(remaining+coalesce(incurred,0)-coalesce(paid,0),0)) mat_cash,
 count(*) filter(where bought and (incurred is null or receipts=0 or received_on is null)) open_materials
 from public.ps_ops_materials where project_id=p.id) m on true
 left join lateral (select sum(amount) labor_cost,sum(paid) labor_paid,sum(balance) labor_due from public.ps_ops_shifts where project_id=p.id) w on true
 left join lateral (select sum(amount) filter(where kind='other_accrual') other_cost,sum(amount) filter(where kind='other_paid') other_paid
 from public.ps_ops_entries where project_id=p.id) o on true
 left join lateral (select sum(abs(e.amount-coalesce((select sum(o.amount) from public.ps_ops_entries o where o.expense_id=e.id),0))) unclassified
 from public.expenses e where e.project_id=p.id and not exists(select from public.labor_disbursements l where l.expense_id=e.id)) x on true
 where public.ps_fin_allowed()
), b as (
 select a.*,original+coalesce(approved_changes,0) contract_value,
 case when mat_accrued is not null or labor_cost is not null or other_cost is not null or certified then coalesce(mat_accrued,0)+coalesce(labor_cost,0)+coalesce(other_cost,0) end incurred,
 case when mat_paid is not null or labor_paid is not null or other_paid is not null then coalesce(mat_paid,0)+coalesce(labor_paid,0)+coalesce(other_paid,0) end paid,
 coalesce(mat_due,0)+coalesce(labor_due,0)+coalesce(other_cost,0)-coalesce(other_paid,0) accrued_due,
 coalesce(committed,0)+labor_left+materials_left+subcontract_left+other_commitments ctc,
 coalesce(mat_cash,0)+coalesce(labor_due,0)+coalesce(other_cost,0)-coalesce(other_paid,0)+labor_left+materials_left+subcontract_left+other_commitments reserve,
 certified and not exists(select from public.ps_ops_entries j where j.project_id=a.id and (j.logged>a.checked_at or j.kind='exception'))
 and not exists(select from public.expenses j where j.project_id=a.id and j.created_at>a.checked_at)
 and not exists(select from public.labor_shifts j where j.project_id=a.id and j.created_at>a.checked_at)
 and not exists(select from public.documents j where j.project_id=a.id and j.created_at>a.checked_at)
 and not exists(select from public.client_payments j where j.project_id=a.id and j.created_at>a.checked_at)
 and not exists(select from public.materials j where j.project_id=a.id and j.created_at>a.checked_at)
 and coalesce(unclassified,0)=0 and open_materials=0 and original is not null and coalesce(reported_receipts,0)=coalesce(collected,0) ready
 from a)
select b.*,contract_value-billed residual,incurred+ctc eac,
 case when ready then (contract_value-incurred-ctc)/nullif(contract_value,0) end margin,
 case when ready and final_cost and ctc=0 and billed=contract_value and outstanding=0 and accrued_due=0 then billed-incurred end profit,
 collected-paid cash_flow from b;
do $$ declare t text; begin
 foreach t in array array['ps_ops_ar','ps_ops_projects','ps_ops_materials','ps_ops_shifts'] loop
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 end loop;
end $$;

-- Track consequential payroll changes prospectively without storing phone numbers or notes.
create table public.ps_ops_labor_history(
 id uuid primary key default gen_random_uuid(), source text not null,
 before_value jsonb, after_value jsonb, actor uuid, changed_at timestamptz not null default clock_timestamp()
);
alter table public.ps_ops_labor_history enable row level security;
revoke all on public.ps_ops_labor_history from public,anon,authenticated;
grant select on public.ps_ops_labor_history to authenticated;
create policy director_read on public.ps_ops_labor_history for select to authenticated using(public.ps_fin_allowed());
create function public.ps_ops_log_labor() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.ps_ops_labor_history(source,before_value,after_value,actor)
 values(tg_table_name,to_jsonb(old)-array['phone','notes','memo','description','payee'],to_jsonb(new)-array['phone','notes','memo','description','payee'],auth.uid());
 return null;
end $$;
revoke all on function public.ps_ops_log_labor() from public,anon,authenticated;
do $$ declare t text; begin
 foreach t in array array['labor_shifts','labor_disbursements','worker_rates','worker_debts','payments'] loop
 execute format('create trigger ps_ops_labor_audit after insert or update or delete on public.%I for each row execute function public.ps_ops_log_labor()',t);
 end loop;
end $$;
