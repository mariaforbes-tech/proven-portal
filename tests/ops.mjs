import {PGlite} from '@electric-sql/pglite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const db = new PGlite()
try{
await db.exec(`
create schema auth;create role anon;create role authenticated;
create function auth.uid() returns uuid language sql as $$ select '00000000-0000-0000-0000-000000000001'::uuid $$;
create function ps_fin_allowed() returns boolean language sql as $$select current_user='authenticated'$$;
create table worker_rates(worker_id uuid primary key,rate_amount numeric);create table projects(id uuid primary key,name text,contract numeric);
create table documents(id uuid primary key,project_id uuid,kind text,status text,total numeric,number text,due_on date,issued_on date);
create table client_payments(id uuid primary key,project_id uuid,paid_on date,amount numeric);
create table expenses(id uuid primary key,project_id uuid,amount numeric,category text,spent_on date);
create table labor_shifts(id uuid primary key,project_id uuid,worker_id uuid,amount numeric,work_date date);
create table labor_disbursements(id uuid primary key,labor_shift_id uuid,expense_id uuid,amount numeric);
create table payments(id uuid primary key,worker_id uuid,amount numeric,paid_on date);
create table worker_debts(id uuid primary key,balance numeric,settled_on date);
create table materials(id uuid primary key,project_id uuid,title text,bought boolean,est_cost numeric,needed_by date);
alter table expenses add column created_at timestamptz default now();
alter table labor_shifts add column created_at timestamptz default now();
alter table documents add column created_at timestamptz default now();
alter table client_payments add column created_at timestamptz default now();
alter table materials add column created_at timestamptz default now();
grant select,update,insert on all tables in schema public to authenticated;grant usage on schema auth to authenticated;`)
await db.exec(fs.readFileSync('finance-ops.sql','utf8'))
const id=n=>"'00000000-0000-0000-0000-"+String(n).padStart(12,'0')+"'"
const p=id(1),m=id(2),e=id(3),s=id(4),t=id(5),g=id(6),i=id(7),c=id(8),a=id(9)
const run=async sql=>db.exec(sql)
const add=(k,f,v)=>run("insert into ps_ops_entries(project_id,kind,occurred,evidence,amount,"+f+") values("+p+",'"+k+"','2020-02-01','"+k+v.replaceAll("'","")+"',"+v+")")
await run(`set role authenticated;insert into projects values(${p},'P',1000),(${id(10)},'B',300);
insert into materials values(${m},${p},'test',true,80,null);
insert into expenses values(${e},${p},80,'materials','2020-02-01'),(${g},${p},120,'labor','2020-02-01');
insert into labor_shifts values(${s},${p},${a},100,null),(${t},${p},${a},100,null);
insert into documents values(${i},${p},'invoice','issued',500,'X',null,null),(${a},${p},'contract','issued',1000,'Y',null,null);
insert into client_payments values(${c},${p},'2020-02-01',200);`)
await add('contract','document_id','1000,'+a)
for(const [k,n] of [['order',100],['received',0],['receipt',0],['accrue',80]]) await add(k,'material_id',n+','+m)
await add('pay','material_id,expense_id','80,'+m+','+e)
await add('group','shift_id,expense_id','70,'+s+','+g)
await add('group','shift_id,expense_id','50,'+t+','+g)
await add('apply','document_id,collection_id','200,'+i+','+c)
await assert.rejects(add('apply','document_id,collection_id','20,'+i+','+c))
await assert.rejects(add('group','shift_id,expense_id','51,'+t+','+g))
await run(`insert into ps_ops_forecast(project_id,revision,as_of,budget,allowance,labor_left,materials_left,subcontract_left,other_commitments,certified,evidence)
values(${p},1,'2020-02-01',700,50,60,10,30,0,true,'doc');`)
const result=async()=> (await db.query('select * from ps_ops_projects where id='+p)).rows[0]
const r=await result()
for(const [k,v] of Object.entries({incurred:280,paid:200,ctc:120,reserve:200,eac:400,margin:0.6,undated:300,collected:200,labor_due:80})) assert.equal(Number(r[k]),v,k)
assert.equal((await db.query('select incurred from ps_ops_projects where id='+id(10))).rows[0].incurred,null)
await add('return','material_id','10,'+m);await add('refund','material_id','10,'+m)
assert.equal(Number((await result()).incurred),270)
await run("insert into worker_rates values("+a+",100);update worker_rates set rate_amount=120")
assert.equal((await db.query("select count(*)::int n from ps_ops_labor_history where source='worker_rates'")).rows[0].n,2)
await run('set role anon')
await assert.rejects(result())
console.log('OK ar, materials, return, payroll partial and grouped, reserve, margin, scopes, anonymous access')
} catch(e){console.error(e.message,e.position,e.where,e.query?.slice(Number(e.position)-100,Number(e.position)+100));process.exitCode=1} finally {await db.close()}
