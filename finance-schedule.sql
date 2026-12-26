-- Operational planning does not confer project access or create attendance or payroll.
create table public.ps_ops_schedule (
 project_id uuid not null references public.projects(id), revision integer not null check(revision>0),
 observed date not null, target_day date, work_state text not null check(work_state in ('confirmed','scheduled','completed','paused','cancelled')),
 source_ref text not null check(length(trim(source_ref))>3), assignments jsonb not null check(jsonb_typeof(assignments)='array'),
 logged timestamptz not null default now(), primary key(project_id,revision),unique(project_id,source_ref,observed));
alter table public.ps_ops_schedule enable row level security;
revoke all on public.ps_ops_schedule from public,anon,authenticated;
grant select on public.ps_ops_schedule to authenticated;
create policy plan_read on public.ps_ops_schedule for select to authenticated using ((select public.ps_fin_allowed()));
create or replace view public.ps_ops_verified with(security_invoker=true) as
with facts as (
select i.*,c.is_held,c.evidence,c.log_day,c.labor_day,c.attendance_day,c.attendance_unlinked,c.labor_unlinked,
 c.materials_count,c.bought_count,c.doc_count,c.tracker_day,c.file_count,c.recorded_expenses,
 t.source_data tracker,t.source_revision,t.source_row,t.source_document,
 coalesce(c.is_held,false) or (t.source_data is not null and (
  (case when t.source_data->>'Cobrado a la fecha' ~ '^-?[0-9]+([.][0-9]+)?$' then (t.source_data->>'Cobrado a la fecha')::numeric end) is distinct from i.collected
  or (case when t.source_data->>'Contrato revisado' ~ '^-?[0-9]+([.][0-9]+)?$' then (t.source_data->>'Contrato revisado')::numeric end) is distinct from i.contract_value
 )) blocked
from public.ps_ops_integrity i join public.ps_ops_context c using(id)
left join lateral (select * from public.ps_ops_tracker_snapshot where project_id=i.id order by source_revision desc limit 1)t on true
where public.ps_fin_allowed())
select v.*,
 is_held,evidence,log_day,labor_day,attendance_day,attendance_unlinked,labor_unlinked,materials_count,bought_count,doc_count,tracker_day,file_count,recorded_expenses,tracker,source_revision,source_row,source_document,blocked,
 (select to_jsonb(a) from public.ps_ops_schedule a where a.project_id=f.id order by revision desc limit 1) work_plan
from facts f cross join lateral jsonb_populate_record(null::public.ps_ops_integrity,to_jsonb(f)||
 case when blocked then jsonb_build_object('ready',false,'ar_ok',false,'outstanding',null,'due',null,'residual',null,'profit',null,'margin',null,'financial_pct',null) else '{}'::jsonb end ||
 jsonb_build_object('issues',array(select (x->>'text')||' · '||(x->>'source') from jsonb_array_elements(f.evidence) x)
 ||array_remove(array[case when blocked then 'Conciliar fuente antes de cobrar o asignar fondos' end,
 case when tracker is null then 'Sin vínculo por ID con Project Tracker' end,
 case when attendance_unlinked>0 then 'Marcaciones sin jornada coincidente por obra, trabajador y día' end,
 case when labor_unlinked>0 then 'Jornadas sin marcación coincidente. Confirmar soporte manual' end],null)||f.issues)) v;
revoke all on public.ps_ops_verified from public,anon,authenticated;
grant select on public.ps_ops_verified to authenticated;
