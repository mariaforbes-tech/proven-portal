-- PS-CFO F1. Additive only. Enroll verified directors separately, never via Data API.
create table public.ps_fin_directors(user_id uuid primary key references auth.users(id));
alter table public.ps_fin_directors enable row level security;
revoke all on public.ps_fin_directors from public,anon,authenticated;
create function public.ps_fin_allowed() returns boolean language sql stable security definer set search_path='' as $$
 select public.is_finance() and exists(select from public.ps_fin_directors where user_id=auth.uid())
$$;
revoke all on function public.ps_fin_allowed() from public,anon;
grant execute on function public.ps_fin_allowed() to authenticated;
create table public.ps_fin_accounts(
 id uuid primary key default gen_random_uuid(), provider text not null, external_id text not null check(length(external_id)>4),
 institution text not null, entity text not null, holder text not null, product text not null,
 currency text not null default 'USD', unique(provider,external_id));
create table public.ps_fin_bank(
 account uuid references public.ps_fin_accounts not null, transaction_id text not null check(length(transaction_id)>0),
 version int not null check(version>0), status text not null check(status in ('pending','posted','removed')),
 occurred date not null, posted date, amount numeric(16,2) not null, currency text not null,
 prior_id text, original_id text, classification text, project_id uuid references public.projects, evidence text,
 reconciliation text not null default 'review' check(reconciliation in ('review','matched','excluded')),
 batch uuid not null, captured_at timestamptz not null default now(), primary key(account,transaction_id,version),
 check(status<>'posted' or posted is not null),check(prior_id is distinct from transaction_id));
create unique index ps_fin_replacement on public.ps_fin_bank(account,prior_id) where prior_id is not null and version=1;
create view public.ps_fin_latest with (security_invoker=true) as
 with b as (select distinct on(account,transaction_id) * from public.ps_fin_bank order by account,transaction_id,version desc)
 select * from b where status<>'removed' and not(status='pending' and exists(select from b p where p.account=b.account and p.prior_id=b.transaction_id and p.status='posted'));
revoke all on public.ps_fin_latest from public,anon,authenticated;
grant select on public.ps_fin_latest to authenticated;
-- No banking write permission for browser roles, including directors.
create table public.ps_fin_debt(
 id uuid default gen_random_uuid(), revision int check(revision>0), account uuid not null references public.ps_fin_accounts,
 as_of date not null, balance numeric, statement_balance numeric, credit_limit numeric check(credit_limit>0),
 available_credit numeric, apr numeric, promo_apr numeric, promo_end date, minimum numeric, due date, overdue numeric,
 autopay boolean, funding uuid references public.ps_fin_accounts, interest numeric, fees numeric, rejected boolean,
 guarantees text, source text not null, primary key(id,revision),unique(account,revision));
create table public.ps_fin_master(
 obligation_id text,revision int check(revision>0),entity text not null,concept text not null,overdue numeric,
 active_project boolean,source_version text not null,source_hash text not null,received_at timestamptz default now(),
 primary key(obligation_id,revision));
-- Append only. Original approval is revision 1. Corrections add a revision with a reason.
create table public.ps_fin_plan(
 id uuid default gen_random_uuid(),revision int default 1 check(revision>0),entity text not null default 'Proven'
 check(entity in ('Proven','Ana','Juliana','Hogar','Miguel','Independiente')),
 kind text not null check(kind in ('opening','income','out','reserve','fixed','received','paid','released','rejected','reversal','transfer','snapshot')),
 category text not null, title text not null check(length(trim(title))>0), due date not null,
 amount numeric(16,2) not null check((amount>=0 or kind='opening') and amount::text<>'NaN'),
 probability text default 'confirmed' not null check(probability in ('confirmed','likely','possible')),
 account_ref text, project_id uuid references public.projects, expense_id uuid references public.expenses, fixed_id uuid references public.fixed_costs,
 parent uuid, occurrence date, ref text not null check(length(trim(ref))>0), reason text,
 cadence text check(cadence in ('weekly','biweekly','monthly','quarterly','yearly','once')), ends date, autopay boolean,
 active boolean not null default true, payload jsonb, created_at timestamptz not null default clock_timestamp(),author uuid not null default auth.uid(),
 primary key(id,revision),unique(entity,ref,revision),
 check(revision=1 or length(trim(coalesce(reason,'')))>0),
 check(kind<>'opening' or (extract(isodow from due)=1 and length(trim(coalesce(account_ref,'')))>4 and category in ('checking','savings','cash'))),
 check(kind<>'fixed' or (cadence is not null and (ends is null or ends>=due))),
 check((parent is null)=(occurrence is null)),check(kind not in ('released','reversal','rejected') or parent is not null));
create unique index ps_fin_open on public.ps_fin_plan(entity,due,account_ref,revision) where kind='opening';
create unique index ps_fin_expense on public.ps_fin_plan(expense_id) where expense_id is not null and revision=1;
create unique index ps_fin_fixed on public.ps_fin_plan(fixed_id) where fixed_id is not null and revision=1;
create view public.ps_fin_current with (security_invoker=true) as select distinct on(id) * from public.ps_fin_plan order by id,revision desc;
revoke all on public.ps_fin_current from public,anon,authenticated;
grant select on public.ps_fin_current to authenticated;
do $ddl$
declare t text;
begin
 foreach t in array array['ps_fin_accounts','ps_fin_bank','ps_fin_debt','ps_fin_master','ps_fin_plan'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('create policy directors_read on public.%I for select to authenticated using ((select public.ps_fin_allowed()))',t);
 end loop;
end $ddl$;
create function public.ps_fin_date(d date,c text,n int) returns date language sql immutable as $$
 select case c when 'once' then d when 'weekly' then d+7*n when 'biweekly' then d+14*n
 else (d+make_interval(months=>n*case c when 'quarterly' then 3 when 'yearly' then 12 else 1 end))::date end
$$;
create function public.ps_fin_guard() returns trigger language plpgsql set search_path=public,pg_temp as $$
declare prev ps_fin_plan; par ps_fin_plan; used numeric; today date:=(now() at time zone 'America/New_York')::date;
begin
 new.created_at:=clock_timestamp(); new.author:=auth.uid();
 perform pg_advisory_xact_lock(hashtextextended(new.entity,41));
 select * into prev from ps_fin_current where id=new.id;
 if new.revision<>coalesce(prev.revision,0)+1 or (prev.id is not null and
 (new.entity,new.kind,new.ref,new.due,new.parent,new.occurrence,new.account_ref,new.expense_id,new.fixed_id,new.cadence)
 is distinct from (prev.entity,prev.kind,prev.ref,prev.due,prev.parent,prev.occurrence,prev.account_ref,prev.expense_id,prev.fixed_id,prev.cadence))
 then raise exception 'Conflicto de versión o identidad'; end if;
 if prev.id is not null and (new.kind in ('snapshot','paid','received','reversal','released','transfer','rejected') or exists(select from ps_fin_current where parent=new.id)) then raise exception 'Con aplicaciones. Registrar reversión documentada'; end if;
 if new.kind in ('received','paid','released','rejected','reversal','transfer','opening') and new.due>today then raise exception 'Fecha efectiva futura'; end if;
 if new.parent is not null then
 select * into par from ps_fin_current where id=new.parent and active and entity=new.entity;
 if par.id is null or not ((par.kind in ('fixed','out') and new.kind in ('paid','rejected','reversal')) or
 (par.kind='income' and new.kind='received') or (par.kind='reserve' and new.kind='released')) then raise exception 'Aplicación inválida'; end if;
 if new.occurrence<par.due or new.occurrence>coalesce(par.ends,'infinity'::date) or
 (par.kind<>'fixed' and new.occurrence<>par.due) or
 (par.kind='fixed' and not exists(select from generate_series(0,least(10000,(new.occurrence-par.due)/7+1)) n where ps_fin_date(par.due,par.cadence,n)=new.occurrence))
 then raise exception 'Vencimiento inválido'; end if;
 select coalesce(sum(case kind when 'reversal' then -amount when 'rejected' then 0 else amount end),0) into used from ps_fin_current where parent=new.parent and occurrence=new.occurrence;
 used:=used+case new.kind when 'reversal' then -new.amount when 'rejected' then 0 else new.amount end;
 if used<0 or used>par.amount then raise exception 'Importe excede saldo'; end if;
 end if;
 return new;
end $$;
create trigger ps_fin_guard before insert on public.ps_fin_plan for each row execute function public.ps_fin_guard();
grant insert(id,revision,entity,kind,category,title,due,amount,probability,account_ref,project_id,expense_id,fixed_id,parent,occurrence,ref,reason,cadence,ends,autopay,active,payload) on public.ps_fin_plan to authenticated;
create policy directors_insert on public.ps_fin_plan for insert to authenticated with check ((select public.ps_fin_allowed()) and author=auth.uid());
-- Outstanding occurrences are calculated across all weeks, independently of the visible filter.
create function public.ps_fin_forecast(week_of date, area text default 'Proven', scenario text default 'confirmed', cutoff date default null)
returns jsonb language plpgsql stable security invoker set search_path=public,pg_temp as $$
declare w date:=date_trunc('week',week_of::timestamp)::date; stop date:=w+90; result jsonb;
begin
 if not ps_fin_allowed() or scenario not in ('confirmed','likely','conservative','delay7','delay14') then raise exception 'Acceso o escenario inválido'; end if;
 if cutoff is not null and cutoff not between w and stop then raise exception 'Corte fuera de rango'; end if;
 with recursive p as materialized (select * from ps_fin_current where active and entity=area),
 opening as (select sum(amount) bal from p where kind='opening' and due=w),
 occurrences(id,n,day) as (
 select id,0,due from p where kind in ('income','out','fixed','reserve') and due<=stop
 union all
 select o.id,n+1,ps_fin_date(p.due,p.cadence,n+1) from occurrences o join p using(id)
 where p.kind='fixed' and p.cadence<>'once' and o.day<least(stop,coalesce(p.ends,stop)) and n<10000
 ),
 remaining as (
 select p.id,p.kind,p.title,p.category,p.probability,p.ref,p.autopay,o.day,
 p.amount as planned,p.amount-coalesce((select sum(case a.kind when 'reversal' then -a.amount else a.amount end)
 from p a where a.parent=p.id and a.occurrence=o.day and a.kind<>'rejected' and a.due<=coalesce(cutoff,stop)),0) amount
 from occurrences o join p using(id) where o.day<=least(stop,coalesce(p.ends,stop))
 ),
 future as materialized (
 select r.*,greatest(w,day+case when kind='income' then case scenario when 'delay7' then 7 when 'delay14' then 14 else 0 end else 0 end) at_day,
 case when kind='income' then case when scenario='conservative' or probability='possible' or (probability='likely' and scenario<>'likely') then 0 else amount end
 when kind='reserve' then 0 else -amount end v from remaining r
 ),
 days as materialized (
 select w+i d,i/7 idx,
 coalesce((select sum(case when kind='paid' then -amount else amount end) from p where due=w+i and kind in ('received','paid','reversal')),0) actual,
 coalesce((select sum(v) from future where at_day=w+i and v>0),0) inc,
 coalesce((select sum(-v) from future where at_day=w+i and v<0),0) spend,
 coalesce((select sum(amount) from future where kind='reserve' and at_day<=w+i),0) protected
 from generate_series(0,coalesce(cutoff,stop)-w) i
 ),
 curve as materialized (select *,bal+sum(actual+inc-spend) over(order by d) closing,bal+sum(actual) over(order by d) posted from days cross join opening),
 weeks as (select idx,min(d) first_day,max(d) last_day,sum(actual) realized,sum(inc) incoming,sum(spend) outgoing,
 (array_agg(closing-actual-inc+spend order by d))[1] starting,(array_agg(closing order by d desc))[1] ending,
 (array_agg(posted order by d desc))[1] realized_end,(array_agg(protected order by d desc))[1] reserved,
 (array_agg(closing-protected order by d desc))[1] free,min(closing-protected) minimum from curve group by idx)
 select jsonb_build_object('week',w,'scope',area,'scenario',scenario,'asof',now(),'opening',(select bal from opening),
 'weeks',(select jsonb_agg(weeks order by idx) from weeks),
 'first_deficit',(select min(d) from curve where closing-protected<0),
 'minimum_date',(select d from curve where closing is not null order by closing-protected,d limit 1),
 'items',(select jsonb_agg(f order by day) from future f where amount>0 and day<=coalesce(cutoff,stop)),
 'actuals',(select jsonb_agg(p order by due) from p where due between w and coalesce(cutoff,stop) and kind in ('paid','received','reversal','rejected','transfer','released','opening')),
 'approved',(select payload from p where kind='snapshot' and due=w and category=scenario and payload->>'cut'=coalesce(cutoff::text,'full') order by created_at limit 1)) into result;
 return result;
end $$;
revoke all on function public.ps_fin_forecast(date,text,text,date) from public,anon;
grant execute on function public.ps_fin_forecast(date,text,text,date) to authenticated;
create function public.ps_fin_sync(rows jsonb) returns integer language plpgsql security definer set search_path='' as $$
declare x public.ps_fin_master; old public.ps_fin_master; n int:=0;
begin
 if not public.ps_fin_allowed() then raise exception 'Sin acceso'; end if;
 perform pg_advisory_xact_lock(710265);
 for x in select * from jsonb_populate_recordset(null::public.ps_fin_master,rows) loop
 if x.obligation_id !~ '^PS-OBL-[0-9]+$' or x.source_hash !~ '^[a-f0-9]{64}$' or x.source_version<>'F1.1' or x.entity not in ('Proven','Ana','Juliana','Hogar','Miguel','Independiente') then raise exception 'Formato inválido'; end if;
 select * into old from public.ps_fin_master where obligation_id=x.obligation_id order by revision desc limit 1;
 if old.revision=x.revision and (old.concept,old.entity,old.overdue,old.active_project,old.source_hash) is not distinct from (x.concept,x.entity,x.overdue,x.active_project,x.source_hash) then continue; end if;
 if x.revision<>coalesce(old.revision,0)+1 then raise exception 'Conflicto de versión';end if;
 x.received_at:=now();
 insert into public.ps_fin_master select x.*;n:=n+1;
 end loop;
 return n;
end $$;
revoke all on function public.ps_fin_sync(jsonb) from public,anon;
grant execute on function public.ps_fin_sync(jsonb) to authenticated;
