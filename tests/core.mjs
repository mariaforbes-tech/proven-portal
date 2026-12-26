import {PGlite} from '@electric-sql/pglite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
let db=new PGlite()
await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$select '00000000-0000-0000-0000-000000000001'::uuid$$;
create function is_finance() returns boolean language sql as $$select true$$;
create table projects(id uuid primary key);create table expenses(id uuid primary key);create table fixed_costs(id uuid primary key);
grant usage on schema auth to authenticated;`)
await db.exec(fs.readFileSync('finance-core.sql','utf8'))
let q=async s=>(await db.query(s)).rows
await db.exec('set role authenticated')
await assert.rejects(q("select ps_fin_forecast('2020-01-01')"))
await db.exec('reset role;insert into auth.users values(auth.uid());insert into ps_fin_directors values(auth.uid());set role authenticated')
await db.exec(`insert into ps_fin_plan(kind,category,title,due,amount,ref,account_ref,cadence) values
('opening','checking','Bank','2020-12-28',1000,'a','bank-123',null),
('out','labor','Labor','2020-12-21',200,'b',null,null),
('reserve','tax','Tax','2020-12-28',50,'c',null,null),
('fixed','op','Rent','2020-12-31',100,'d',null,'monthly'),
('income','ar','Invoice','2020-12-30',300,'e',null,null),
('transfer','internal','T','2020-12-30',999,'f',null,null);
insert into ps_fin_plan(kind,category,title,due,amount,ref,parent,occurrence) select 'paid','labor','Part','2020-12-29',80,'p',id,due from ps_fin_current where ref='b';`)
console.log('seeded')
let forecast=async(s='confirmed',c='null')=>(await q("select ps_fin_forecast('2020-12-31','Proven','"+s+"',"+c+") f"))[0].f
let f=await forecast()
assert.equal(f.weeks.length,13);assert.equal(f.weeks[0].free,950);assert.equal(f.weeks[1].starting,1000)
assert.equal(f.items.find(x=>x.ref==='b').amount,120)
assert.deepEqual(f.items.filter(x=>x.ref==='d').map(x=>x.day),['2020-12-31','2021-01-31','2021-02-28'])
assert.equal((await forecast('delay7')).weeks[0].free,650)
assert.equal((await forecast('delay14')).weeks[1].free,650)
assert.equal((await forecast('confirmed',"'2020-12-31'")).weeks[0].last_day,'2020-12-31')
assert.equal((await forecast('conservative')).weeks[0].free,650)
await assert.rejects(q("insert into ps_fin_plan(kind,category,title,due,amount,ref,parent,occurrence) select 'paid','labor','Over','2020-12-29',121,'over',id,due from ps_fin_current where ref='b'"))
await db.exec(`reset role; insert into ps_fin_accounts(id,provider,external_id,institution,entity,holder,product) select gen_random_uuid(),'abc','account'||n,'Bank','test','test','test' from generate_series(1,2)n;`)
let insert=`insert into ps_fin_bank(account,transaction_id,version,status,occurred,posted,amount,currency,batch) select id,t,1,'pending',current_date,null,-100,'USD',gen_random_uuid() from ps_fin_accounts cross join unnest(array['a','b']) t on conflict do nothing`
await Promise.all([q(insert),q(insert)]);await q(insert)
assert.equal((await q('select * from ps_fin_latest')).length,4)
await db.exec("insert into ps_fin_bank(account,transaction_id,version,status,occurred,posted,amount,currency,batch,prior_id) select id,'c',1,'posted',current_date,current_date,-100,'USD',gen_random_uuid(),'a' from ps_fin_accounts")
assert.equal((await q('select * from ps_fin_latest')).length,4)
await db.exec('delete from ps_fin_directors;set role authenticated')
assert.equal((await q('select * from ps_fin_latest')).length,0)
await assert.rejects(q('select * from ps_fin_directors'))
console.log('Core OK. PGlite single instance, concurrent requests serialized.')
await db.close()
