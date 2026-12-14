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
 await page.waitForFunction(()=>[...document.querySelector('[aria-label="Projeto científico"]')?.options??[]].some(option=>option.textContent==='Browser fixture'));
 await page.locator('.taxonomySidebar nav button').filter({hasText:'Gestão do corpus'}).click();
 await page.locator('input[type=file]').setInputFiles({name:'fixture.csv',mimeType:'text/csv',buffer:Buffer.from('respondent_id,text\nR1,"alpha beta gamma"\nR2,"alpha beta delta"\nR3,"alpha beta epsi