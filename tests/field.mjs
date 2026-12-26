import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
for(const name of ['obra','bitacora']){
 const code=fs.readFileSync(new URL('../'+name+'.html',import.meta.url),'utf8').split('<script>').at(-1).split('</script>')[0];
 new vm.Script(code);
 const fn=code.slice(code.indexOf('async function allRows'),code.indexOf('const projects=await allRows'));
 const read=vm.runInNewContext(fn+';allRows');
 const rows=await read(()=>({range:async start=>({data:Array.from({length:Math.min(90,700-start)},(_,i)=>({id:start+i+1})),count:700})}));
 assert.equal(rows.length,700);assert(code.includes("status==='active'"));assert(code.includes("America/New_York"));
 await assert.rejects(read(()=>({range:async()=>({data:[],count:2})})));
 if(name==='bitacora'){
   assert(code.includes('if(!editing && records.some'));assert(code.includes("eq('updated_at',editing.updated_at)"));assert(!code.includes('.upsert('));
 }
}
console.log('OK syntax, 700 records, truncated reads blocked, edit guards present.');
const code=fs.readFileSync(new URL('../bitacora.html',import.meta.url),'utf8').split('<script>').at(-1).split('</script>')[0];
class Node {
 children=[];value='';style={};
 append(...kids){this.children.push(...kids)}
 add(x){this.append(x)}
 replaceChildren(){this.children=[]}
}
const nodes={};
const get=id=>nodes[id]??=new Node();
const writes=[],logs=[{id:'1',project_id:'good',work_date:'2020-01-01',activity:'test',notes:'',crew:['test'],updated_at:'now'}];
const db={auth:{getUser:async()=>({data:{user:{id:'A'}}})},from(name){
 const filters=[];
 return {select(){return this},order(){return this},eq(...a){filters.push(a);return this},
 single:async()=>({data:{status:'approved',is_admin:true}}),
 range:async()=>{const data=name==='projects'?[{id:'good',status:'active'},{id:'bad',status:'paused'}]:logs;return{data,count:data.length}},
 insert(data){writes.push(['insert',data,filters]);return this},update(data){writes.push(['update',data,filters]);return this},
 maybeSingle:async()=>({data:{id:'1'}})};
}};
await vm.runInNewContext(code,{document:{getElementById:get,createElement:()=>new Node()},window:{supabase:{createClient:()=>db},PORTAL_CONFIG:{},scrollTo(){}},Option:class{constructor(t,v){this.value=v}}});
assert.deepEqual(get('project').children.map(n=>n.value),['','good']);
get('date').value='2020-01-01';get('activity').value='work';get('crew').value='team';
await get('save').onclick();assert.equal(writes.length,0);
get('logs').children[0].children.at(-1).onclick();
await Promise.all([get('save').onclick(),get('save').onclick()]);
assert.equal(writes.length,1);assert.equal(writes[0][0],'update');assert(writes[0][2].some(a=>a[0]==='updated_at'&&a[1]==='now'));
get('date').value='2020-01-02';get('activity').value='work';get('crew').value='team';
await Promise.all([get('save').onclick(),get('save').onclick()]);
assert.equal(writes.length,2);assert.equal(writes[1][0],'insert');
console.log('OK mocked bitacora: paused project excluded, implicit overwrite prevented, explicit update and double-submit guard.');
