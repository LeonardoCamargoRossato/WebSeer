const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const path=require('node:path');
const fs=require('node:fs');

(async()=>{
 const base=process.env.TEST_URL||'http://127.0.0.1:4173/';let server;let target=base;
 if(!process.env.TEST_URL){server=spawn(process.execPath,[path.resolve('node_modules/vite/bin/vite.js'),'preview','--host','127.0.0.1','--port','4173','--strictPort'],{stdio:'ignore'});let ready=false;for(let i=0;i<80;i++){try{const response=await fetch(base);if(response.ok){ready=true;break}}catch{}await new Promise(resolve=>setTimeout(resolve,250))}if(!ready)throw new Error('Vite preview did not start')}
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const context=await browser.newContext({viewport:{width:1440,height:1000}});const page=await context.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));await page.route('**/*',route=>new URL(route.request().url()).origin===new URL(target).origin?route.continue():route.abort());
 const seed=`<!doctype html><script>const request=indexedDB.open('webseer',5);request.onupgradeneeded=()=>{const db=request.result;for(const name of ['pdfs','documents','snapshots','runs','reports','videoDrafts','publishingSchedules','publishingQueue','scientificProjects','scientificCorpora'])if(!db.objectStoreNames.contains(name))db.createObjectStore(name,{keyPath:'id'})};request.onsuccess=()=>{const db=request.result;const tx=db.transaction(['documents','snapshots'],'readwrite');tx.objectStore('documents').put({id:'legacy-document',name:'preserved'});tx.objectStore('snapshots').put({id:'legacy-snapshot',name:'preserved'});tx.oncomplete=()=>{db.close();document.body.textContent='seeded'}};</script>`;
 await page.route('**/__taxonomy_seed',route=>route.fulfill({status:200,contentType:'text/html',body:seed}));await page.goto(new URL('__taxonomy_seed',target).href);await page.getByText('seeded').waitFor();
 await page.goto(target,{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Taxonomy Lab',exact:true}).click();
 await page.getByRole('heading',{name:'Taxonomy Lab',exact:true,level:1}).waitFor();await page.getByRole('button',{name:'Criar projeto',exact:true}).click();
 await page.getByLabel('Título do projeto').fill('Browser fixture');await page.getByRole('button',{name:'Salvar projeto',exact:true}).click();
 await page.locator('.taxonomySidebar nav button').filter({hasText:'Gestão do corpus'}).click();
 await page.locator('input[type=file]').setInputFiles({name:'fixture.csv',mimeType:'text/csv',buffer:Buffer.from('respondent_id,text\nR1,"Uma frase. Outra!"\n')});
 await page.getByText('fixture.csv',{exact:true}).waitFor();await page.getByRole('button',{name:'Continuar',exact:true}).click();
 await page.getByRole('button',{name:'Continuar',exact:true}).click();await page.getByRole('button',{name:'Continuar',exact:true}).click();
 await page.locator('.taxonomyMetrics').getByText('1',{exact:true}).first().waitFor();const importButton=page.getByRole('button',{name:'Importar revisão',exact:true});if(!await importButton.isEnabled())throw new Error('Review import disabled: '+await page.locator('.taxonomyWizardBody').innerText());await importButton.click();
 await page.getByText('Revisão do corpus salva',{exact:true}).waitFor();
 await page.locator('.taxonomySidebar nav button').filter({hasText:'Pré-processamento textual'}).click();await page.getByRole('heading',{name:'Pré-processamento textual'}).waitFor();await page.getByText('frase',{exact:false}).first().waitFor();
 await page.locator('.taxonomySidebar nav button').filter({hasText:'Matriz de similaridade'}).click();await page.getByRole('heading',{name:'Matriz de similaridade',level:2}).waitFor();await page.locator('.taxonomyFormGrid select').nth(3).selectOption('jaccard');
 const stores=await page.evaluate(()=>new Promise((resolve,reject)=>{const request=indexedDB.open('webseer');request.onsuccess=()=>{const db=request.result;const names=[...db.objectStoreNames];const tx=db.transaction(['documents','snapshots','scientificProjects','scientificCorpora'],'readonly');const projects=tx.objectStore('scientificProjects').getAll(),corpora=tx.objectStore('scientificCorpora').getAll(),doc=tx.objectStore('documents').get('legacy-document'),snapshot=tx.objectStore('snapshots').get('legacy-snapshot');tx.oncomplete=()=>{db.close();resolve({names,projects:projects.result,corpora:corpora.result,doc:doc.result,snapshot:snapshot.result})};tx.onerror=()=>reject(tx.error)}}));
 assert.ok(stores.names.includes('documents')&&stores.names.includes('snapshots'),'legacy stores survive additive upgrade');assert.equal(stores.doc.name,'preserved');assert.equal(stores.snapshot.name,'preserved');assert.equal(stores.projects.length,1);assert.equal(stores.corpora.length,1);assert.equal(stores.corpora[0].records.length,1);
 await page.setViewportSize({width:390,height:844});await page.reload();await page.getByRole('heading',{name:'Matriz de similaridade',level:2}).waitFor();const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth);assert.equal(overflow,false,'Taxonomy Lab does not introduce horizontal page overflow on mobile');assert.deepEqual(errors,[]);
 await browser.close();if(server)server.kill('SIGTERM');console.log('PASS: same-origin v5→v6 IndexedDB preservation, corpus workflow, B1/B2 rendering, and mobile layout.');
})().catch(error=>{console.error(error);process.exit(1)});
