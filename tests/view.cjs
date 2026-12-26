const {chromium}=require('playwright'), assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const width of [390,1440]){
 const p=await browser.newPage({viewport:{width,height:850}}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.abort());
 await p.setContent('<div id="ps-cfo"></div>');
 await p.addStyleTag({path:'finance.css'});
 for(const name of ['finance-ops','finance-effects','finance-details','finance'])await p.addScriptTag({path:name+'.js'});
 await p.evaluate(async()=>{
 const builder=new Proxy({then(resolve){resolve({data:[]})}},{get(o,k){return o[k]||(()=>builder)}});
 window.API={sb:{from:()=>builder,rpc:async n=>n==='ps_fin_allowed'?{data:true}:window.down?{error:{code:'offline'}}:{data:{opening:null,weeks:Array.from({length:13},()=>({outgoing:0,realized:0,incoming:0,reserved:0,first_day:'2020-12-28',last_day:'2021-01-03'}))}}}};
 await PSCFO.mount(document.querySelector('#ps-cfo'))
 });
 for(const b of await p.locator('nav button').all()){
 await b.click();await p.waitForFunction(()=>document.querySelector('[role=status]').innerText.includes('F1.1'),null,{timeout:2000});
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),await b.innerText());
 }
 await p.getByText('Weekly Budget',{exact:true}).click();
 assert.equal(await p.locator('tbody tr').count(),13);
 assert.doesNotMatch(await p.locator('tbody').innerText(),/\$0\.00/);
 assert.match(await p.locator('tbody').innerText(),/Sin registros/);
 await p.getByText('Vincular fuente',{exact:true}).click();
 await p.getByText(/Sin saldos nuevos/).waitFor({timeout:2500});
 await p.getByText('Nueva partida',{exact:true}).click();
 await p.evaluate(()=>window.down=true);
 await p.getByText('Actualizar',{exact:true}).click();
 assert.match(await p.locator('[role=status]').innerText(),/Última lectura/);
 assert.equal(await p.locator('tbody tr').count(),13);
 assert.deepEqual(errors,[]);console.log(width,'OK isolated tabs, weekly rows, empty sources and stale data');
 await p.close()
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
