-- Only a dated, attributable certificate may supply a physical progress percentage.
create table public.ps_ops_certificates (
 project_id uuid not null references public.projects(id), revision integer not null check(revision>0),
 observed date not null,valid_through date not null check(valid_through>=observed),
 certified_pct numeric(5,2) not null check(certified_pct between 0 and 100),
 source_ref text not null check(length(trim(source_ref))>3),
 certified_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 primary key(project_id,revision),unique(project_id,source_ref,observed)
);
alter table public.ps_ops_certificates enable row level security;
revoke all on public.ps_ops_certificates from public,anon,authenticated;
grant select on public.ps_ops_certificates to authenticated;
create policy certificate_read on public.ps_ops_certificates for select to authenticated using ((select public.ps_fin_allowed()));
-- F1. Read-only evidence. No joins to line items after aggregation.
create or replace view public.ps_ops_integrity with(security_invoker=true) as
with src as (
 select i.*,coalesce(left(i.notes,10)='POINTS_V1|',false) is_point,
 case when left(i.notes,10)='POINTS_V1|' and pg_input_is_valid(substr(i.notes,11),'jsonb')
 then substr(i.notes,11)::jsonb->>'earned' end pts
 from public.scope_items i where public.ps_fin_allowed()
), prog as (
 select project_id,is_point, kind='todo' and not is_point is_task,
 not is_point and coalesce(kind,'phase')='phase' and cadence='once' is_phase,
 status,weight,case when pts~'^[0-9]{1,12}([.][0-9]{1,8})?$' then pts::numeric end earned
 from src
), work as (
 select project_id,count(*) filter(where is_task) tasks,count(*) filter(where is_task and status='done') completed,
 count(*) filter(where is_point) points,count(*) filter(where is_phase) phases,
 case when bool_and(coalesce(weight>0 and earned between 0 and weight,false)) filter(where is_point)
 then round(100*sum(earned) filter(where is_point)/nullif(sum(weight) filter(where is_point),0),2) end point_pct,
 case when bool_and(coalesce(weight>0 and status in ('done','pending','active','blocked'),false)) filter(where is_phase)
 then round(100*sum(case when status='done' then weight else 0 end) filter(where is_phase)/
 nullif(sum(weight) filter(where is_phase),0),2) end phase_pct
 from prog group by project_id
), docs as (
 select d.project_id,
 count(*) filter(where d.kind='contract') contracts,
 count(*) filter(where d.kind='invoice') invoices,
 array_agg(d.id order by d.id) filter(where d.kind='invoice') invoice_ids,
 array_agg(d.id order by d.id) filter(where d.kind='contract') contract_ids,
 bool_or(d.kind='invoice' and (d.total is null or d.total<=0 or d.number is null or d.issued_on is null)) bad_invoice,
 bool_or(d.kind='change_order' and d.status='signed' and (d.total is null or d.total=0)) bad_change,
 count(*) filter(where d.kind='invoice')<>count(distinct lower(trim(d.number))) filter(where d.kind='invoice') duplicate_invoice,
 count(*) filter(where d.kind='change_order')<>count(distinct lower(trim(d.number))) filter(where d.kind='change_order') duplicate_change
 from public.documents d where d.status in ('signed','issued','paid') and public.ps_fin_allowed() group by d.project_id
), cash as (
 select e.project_id,count(*) applications,
 bool_or(c.id is null or c.paid_on is distinct from e.occurred or c.amount is null or c.amount<=0 or c.amount<
   (select sum(b.amount) from public.ps_ops_entries b where b.collection_id=e.collection_id)
   or i.id is null or i.balance<0 or i.billed is null) bad_link
 from public.ps_ops_entries e
 left join public.client_payments c on c.id=e.collection_id and c.project_id=e.project_id
 left join public.ps_ops_ar i on i.id=e.document_id and i.project_id=e.project_id
 where e.kind='apply' and public.ps_fin_allowed() group by e.project_id
), facts as (
 select o.*,(select case when (now() at time zone 'America/New_York')::date between observed and valid_through then certified_pct end
 from public.ps_ops_certificates where project_id=o.id and observed<=(now() at time zone 'America/New_York')::date order by revision desc limit 1) measured,p.pct_manual manual_pct,w.tasks,w.completed,w.points,w.phases,
 case when w.points>0 then w.point_pct else w.phase_pct end weighted_pct,
 d.invoice_ids,d.contract_ids,d.invoices,c.applications,
 (select count(distinct m.worker_id) from public.project_members m where m.project_id=o.id) assigned_count,
 (select count(*) from public.time_entries a where a.project_id=o.id) attendance_count,
 (select count(*) from public.labor_shifts s where s.project_id=o.id) shift_count,
 exists(select from public.tracker_reconciliation r where r.project_id=o.id and coalesce(r.status,'pending')='pending') tracker_pending,
 coalesce(d.contracts=1 and o.original>0 and o.contract_value>0 and not d.duplicate_change and not d.bad_change,false) contract_ok,
 coalesce(d.invoices>0 and not d.duplicate_invoice and not d.bad_invoice and o.billed>=0,false) bill_ok,
 coalesce(c.applications>0 and not c.bad_link and o.collected>0 and o.collected=o.reported_receipts and o.collected<=o.billed,false) cash_ok,
 coalesce(o.mat_accrued,o.labor_cost,o.other_cost) is not null has_cost
 from public.ps_ops_projects o join public.projects p on p.id=o.id left join work w on w.project_id=o.id
 left join docs d on d.project_id=o.id left join cash c on c.project_id=o.id
 where public.ps_fin_allowed()
), tested as (
 select f.*,coalesce(contract_ok and bill_ok and cash_ok and billed<=contract_value and not tracker_pending,false) ar_ok,
 array_remove(array[
 case when not contract_ok then 'Contrato o adicionales sin validar' end,
 case when not bill_ok then 'Facturación ausente, incompleta o repetida' end,
 case when not cash_ok then 'Sin aplicaciones de cobro conciliadas' end,
 case when billed>contract_value then 'Facturación mayor que el contrato validado' end,
 case when tracker_pending then 'Diferencia pendiente en Project Tracker' end,
 case when not has_cost then 'Sin costos devengados respaldados' end,
 case when unclassified>0 then 'Gastos por vincular' end,
 case when open_materials>0 then 'Compra sin soporte, recepción o devengo' end,
 case when ready is not true then 'Estimación o conciliación por revisar' end,
 case when assigned_count=0 then 'Sin asignación registrada' end,
 case when attendance_count>0 and shift_count=0 then 'Asistencia sin jornadas registradas' end,
 case when points>0 and weighted_pct is null then 'Puntos incompletos o inválidos' end,
 case when measured is null then 'Avance físico sin certificación vigente verificable' end
 ]::text[],null) issues
 from facts f
), valid as (
 select t.*,coalesce(t.ready and t.ar_ok and t.has_cost and t.eac>0 and t.budget>0 and t.incurred>0,false) complete
 from tested t
)
select id,name,tracker_contract,original,approved_changes,
 case when bill_ok then billed end billed,
 case when cash_ok and bill_ok then collected end collected,
 case when ar_ok then due end due,
 case when ar_ok then outstanding end outstanding,
 case when ar_ok then undated end undated,
 case when ar_ok then future end future,
 other_cost,other_paid,committed,case when mat_accrued is not null then mat_due end mat_due,
 mat_accrued,mat_paid,case when committed>0 or mat_accrued is not null then mat_cash end mat_cash,open_materials,
 labor_cost,labor_due,labor_paid,unclassified,budget,allowance,revision,as_of,checked_at,certified,final_cost,
 labor_left,materials_left,subcontract_left,other_commitments,milestones,reported_receipts,
 case when contract_ok then contract_value end contract_value,
 case when has_cost then incurred end incurred,paid,
 case when has_cost then accrued_due end accrued_due,ctc,
 case when reserve>0 or complete then reserve end reserve,complete ready,
 case when contract_ok and bill_ok and billed<=contract_value then residual end residual,
 case when has_cost then eac end eac,
 case when complete then margin end margin,case when complete then profit end profit,
 case when ar_ok and paid is not null then cash_flow end cash_flow,
 coalesce(completed,0) task_done,coalesce(tasks,0) task_count,
 measured::numeric physical_pct,assigned_count,issues,
 case when ar_ok then round(100*collected/nullif(contract_value,0),2) end financial_pct,
 round(100.0*completed/nullif(tasks,0),2) task_pct,
 manual_pct,weighted_pct,attendance_count,shift_count,
 case when points>0 then 'POINTS_V1' when phases>0 then 'phase' end weighted_source,
 invoice_ids,contract_ids,applications,ar_ok,contract_ok,bill_ok,cash_ok,tracker_pending,
 outstanding raw_outstanding,due raw_due,billed raw_billed,collected raw_collected,contract_value raw_contract_value
from valid where public.ps_fin_allowed();
revoke all on public.ps_ops_integrity from public,anon,authenticated;
grant select on public.ps_ops_integrity to authenticated;
