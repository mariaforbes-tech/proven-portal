-- Director-only operational evidence. Never creates a payment, invoice, contract or task.
create table public.ps_ops_evidence(
 project_id uuid not null references public.projects(id),
 subject text not null check(subject in ('collection','scope','identity','schedule','cost')),
 revision integer not null check(revision>0),
 observed date not null, source_ref text not null check(length(trim(source_ref))>3),
 observation text not null check(length(trim(observation))>3),
 hold boolean not null, logged timestamptz not null default now(),
 primary key(project_id,subject,revision), unique(project_id,subject,source_ref,observed)
);
alter table public.ps_ops_evidence enable row level security;
revoke all on public.ps_ops_evidence from public,anon,authenticated;
grant select on public.ps_ops_evidence to authenticated;
create policy evidence_read on public.ps_ops_evidence for select to authenticated using ((select public.ps_fin_allowed()));
create view public.ps_ops_context with(security_invoker=true) as
with e as (select distinct on(project_id,subject) * from public.ps_ops_evidence order by project_id,subject,revision desc)
select p.id, p.name, p.client, p.address, p.status, p.starts_on, p.ends_on,
 (select bool_or(hold) from e where project_id=p.id) is_held,
 (select jsonb_agg(jsonb_build_object('day',observed,'source',source_ref,'text',observation,'hold',hold,'subject',subject) order by hold desc,observed desc,subject) from e where project_id=p.id) evidence,
 (select max(work_date) from public.project_daily_log where project_id=p.id) log_day,
 (select max(work_date) from public.labor_shifts where project_id=p.id) labor_day,
 (select max(clock_in at time zone 'America/New_York')::date from public.time_entries where project_id=p.id) attendance_day,
 (select count(*) from public.time_entries t where t.project_id=p.id and not exists(select from public.labor_shifts s where s.worker_id=t.worker_id and s.project_id=t.project_id and s.work_date=(t.clock_in at time zone 'America/New_York')::date)) attendance_unlinked,
 (select count(*) from public.labor_shifts s where s.project_id=p.id and not exists(select from public.time_entries t where s.worker_id=t.worker_id and s.project_id=t.project_id and s.work_date=(t.clock_in at time zone 'America/New_York')::date)) labor_unlinked,
 (select count(*) from public.materials where project_id=p.id) materials_count,
 (select count(*) from public.materials where project_id=p.id and bought) bought_count,
 (select count(*) from public.documents where project_id=p.id and status not in ('void','draft')) doc_count,
 (select max(observed_on) from public.tracker_reconciliation where project_id=p.id) tracker_day,
 (select count(*) from public.project_files where project_id=p.id) file_count,
 (select sum(amount) from public.expenses where project_id=p.id) recorded_expenses
from public.projects p where public.ps_fin_allowed();
revoke all on public.ps_ops_context from public,anon,authenticated;
grant select on public.ps_ops_context to authenticated;
-- Source snapshots by workbook revision and stable portal identity. No name-based matches.
create table public.ps_ops_tracker_snapshot(
 source_document text not null, source_revision timestamptz not null, source_row integer not null,
 project_id uuid references public.projects(id), source_data jsonb not null,
 recorded_at timestamptz default now() not null,
 primary key(source_document,source_revision,source_row),
 unique(source_document,source_revision,project_id),
 check(source_data->>'ID portal' is not distinct from project_id::text));
alter table public.ps_ops_tracker_snapshot enable row level security;
revoke all on public.ps_ops_tracker_snapshot from public,anon,authenticated;
grant select on public.ps_ops_tracker_snapshot to authenticated;
create policy snapshot_read on public.ps_ops_tracker_snapshot for select to authenticated using ((select public.ps_fin_allowed()));
create view public.ps_ops_verified with(security_invoker=true) as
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
 is_held,evidence,log_day,labor_day,attendance_day,attendance_unlinked,labor_unlinked,materials_count,bought_count,doc_count,tracker_day,file_count,recorded_expenses,tracker,source_revision,source_row,source_document,blocked
from facts f cross join lateral jsonb_populate_record(null::public.ps_ops_integrity,to_jsonb(f)||
 case when blocked then jsonb_build_object('ready',false,'ar_ok',false,'outstanding',null,'due',null,'residual',null,'profit',null,'margin',null,'financial_pct',null) else '{}'::jsonb end ||
 jsonb_build_object('issues',array(select (x->>'text')||' · '||(x->>'source') from jsonb_array_elements(f.evidence) x)
 ||array_remove(array[case when blocked then 'Conciliar fuente antes de cobrar o asignar fondos' end,
 case when tracker is null then 'Sin vínculo por ID con Project Tracker' end,
 case when attendance_unlinked>0 then 'Marcaciones sin jornada coincidente por obra, trabajador y día' end,
 case when labor_unlinked>0 then 'Jornadas sin marcación coincidente. Confirmar soporte manual' end],null)||f.issues)) v;
revoke all on public.ps_ops_verified from public,anon,authenticated;
grant select on public.ps_ops_verified to authenticated;
