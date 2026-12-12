const {chromium}=require('playwright');
const assert=require('node:assert/strict');

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const context=await browser.newContext({viewport:{width:1440,height:1000}});const page=await context.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
 const base=process.env.TEST_URL||'http://127.0.0.1:4173/';await page.goto('about:blank');
 await page.evaluate(()=>new Promise((resolve,reject)=>{const request=indexedDB.open('webseer',4);request.onupgradeneeded=()=>{const db=request.result;for(const name of ['pdfs','documents','snapshots','runs','reports','videoDrafts','publishingSchedules','publishingQueue'])if(!db.objectStoreNames.contains(name))db.createObjectStore(name,{keyPath:'id'})};request.onsuccess=()=>{request.result.close();resolve()};request.onerror=()=>reject(request.error)}));
 await page.goto(base,{waitUntil:'networkidle'});await page.getByRole('button',{name:'Taxonomy Lab',exact:true}).click();
 await page.getByRole('heading',{name:'Taxonomy Lab',exact:true}).waitFor();await page.getByRole('button',{name:'Criar projeto',exact:true}).click();
 await page.getByLabel('Título do projeto').fill('Browser fixture');await page.getByRole('button',{name:'Salvar projeto',exact:true}).click();
 await page.locator('.taxonomySidebar nav button').filter({hasText:'Gestão do corpus'}).click();
 await page.locator('input[type=file]').setInputFiles({name:'fixture.csv',mimeType:'text/csv',buffer:Buffer.from('respondent_id,text\nR1,"Uma frase. Outra!"\n')});
 await page.getByText('fixture.csv',{exact:true}).waitFor();await page.getByRole('button',{name:'Continuar',exact:true}).click();
 await page.getByRole('button',{name:'Continuar',exact:true}).click();await page.getByRole('button',{name:'Continuar',exact:true}).click();
 await page.locator('.taxonomyMetrics').getByText('1',{exact:true}).first().waitFor();await page.getByRole('button',{name:'Importar revisão',exact:true}).click();
 await page.getByText('Revisão do corpus salva',{exact:true}).waitFor();await page.reload();
 await page.getByRole('button',{name:'Taxonomy Lab',exact:true}).click();await page.locator('.taxonomySidebar nav button').filter({hasText:'Projetos de pesquisa'}).click();
 await page.getByText('Browser fixture',{exact:true}).waitFor();const stores=await page.evaluate(()=>new Promise((resolve,reject)=>{const request=indexedDB.open('webseer');request.onsuccess=()=>{const db=request.result;const names=[...db.objectStoreNames];const tx=db.transaction(['documents','snapshots','scientificProjects','scientificCorpora'],'readonly');const projects=tx.objectStore('scientificProjects').getAll(),corpora=tx.objectStore('scientificCorpora').getAll();tx.oncomplete=()=>{db.close();resolve({names,projects:projects.result,corpora:corpora.result})};tx.onerror=()=>reject(tx.error)}}));
  assert.ok(stores.names.includes('documents')&&stores.names.includes('snapshots'),'legacy v4 stores survive additive upgrade');assert.equal(stores.projects.length,1);assert.equal(stores.corpora.length,1);assert.equal(stores.corpora[0].records.length,1);
  await page.setViewportSize({width:390,height:844});await page.reload();await page.getByRole('button',{name:'Taxonomy Lab',exact:true}).click();const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth);assert.equal(overflow,false,'Taxonomy Lab does not introduce horizontal page overflow on mobile');assert.deepEqual(errors,[]);
  await browser.close();console.log('PASS: additive IndexedDB v4→v5 upgrade, project/corpus workflow, reload persistence, and mobile page width.');
})().catch(error=>{console.error(error);process.exit(1)});
