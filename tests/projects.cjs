const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox']})
 try{for (const width of [360,390,1440]){
 const p=await b.newPage({viewport:{width,height:850}}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.abort());
 await p.setContent('<div id="app"></div>');
 await p.addStyleTag({path:(process.env.BASE||'.')+'/styles.css'});
 await p.addStyleTag({path:"finance.css"});
 await p.addScriptTag({path:(process.env.BASE||'.')+'/i18n.js'});
 await p.evaluate(()=>{
 const row={id:'test',task_count:4,task_done:1,task_pct:25,physical_pct:null,margin:.98,ready:false,issues:['Revisar'],outstanding:null,raw_outstanding:999,profit:302};
 window.API={live:true,onRecovery:()=>{},session:async()=>({id:'me'}),myProfile:async()=>({id:'me',full_name:'Test',status:'approved',is_finance:true}),profiles:async()=>[],projects:async()=>[{name:'Test project',id:'test',status:'active',members:[],integrity:row},{name:'Future',id:'next',status:'paused',members:[],integrity:{id:'next',task_count:0,work_plan:{work_state:'confirmed',assignments:[]}}}],allScope:async()=>[]}
 location.hash='projects';
 });
 await p.addScriptTag({path:'app.js'});
 await p.waitForTimeout(100);
 const t=await p.locator('#app').innerText();
 assert.deepEqual(errors,[]);assert.match(t,/Test project/i);assert.match(t,/Sin asignación registrada/i);assert.match(t,/25 ?%/);assert.doesNotMatch(t,/999|98 ?%/);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width);
 await p.getByText(/Por programar/).first().click();
 const next=await p.locator('.pcard').innerText();assert.match(next,/Trabajo confirmado/);assert.doesNotMatch(next,/Paused|0 \/ 0/);
 console.log(width,'OK project cards, financial isolation and progress');await p.close()
 }}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
