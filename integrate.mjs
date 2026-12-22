import {readFileSync,writeFileSync,mkdirSync,cpSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
const [source,dest]=process.argv.slice(2);
if(!source||!dest||existsSync(dest))throw Error('Provide the exported modules folder and a new output folder');
const read=file=>readFileSync(resolve(source,file),'utf8');
const local=file=>readFileSync(new URL(file,import.meta.url),'utf8');
function replace(str,anchor,patch){
 if(str.split(anchor).length!==2)throw Error('Unexpected Worker version at '+anchor);
 return str.replace(anchor,()=>patch);
}
let research='import {annualHistory,signals} from "./monitor.mjs";\n'+read('research.js');
research=replace(research,'const fresh=recent.filter(f=>!known.has(f.accession)||f.financial&&!known.get(f.accession));',
 'const fresh=recent.filter(f=>!known.has(f.accession)||f.financial&&!JSON.parse(known.get(f.accession)||"null")?.history);');
research=replace(research,'JSON.stringify(compareFacts(facts,f))','JSON.stringify(enrich(facts,f))');
research+='\nfunction enrich(facts,f){const metrics=compareFacts(facts,f);return {...metrics,signals:signals(metrics),history:annualHistory(facts,f.filed)};}\n';
let index='import {project} from "./monitor.mjs";\n'+read('index.js');
index=replace(index,'return {...value,savedAt:',`const latest=await db.prepare("SELECT metrics FROM filings WHERE symbol=? AND metrics IS NOT NULL ORDER BY filed DESC,period DESC LIMIT 1").bind(symbol==="HEI.A"?"HEI":symbol).first();
  const history=project(JSON.parse(latest?.metrics??"null")?.history??[],value.scenarios,valuation);
  return {...value,history,savedAt:`);
index=replace(index,'return {...quoteView,rows,plan',`const changes=await all(db,"SELECT symbol,period,metrics FROM filings WHERE review_status='new' AND metrics IS NOT NULL ORDER BY filed DESC,period DESC LIMIT 60");
  const notices=changes.map(f=>({symbol:f.symbol,period:f.period,signals:JSON.parse(f.metrics).signals??[]})).filter(f=>f.signals.length);
  return {...quoteView,notices,rows,plan`);
let ui=replace(read('ui.js'),'  function renderValuation(){',local('panel.txt')+'  function renderValuation(){');
ui=replace(ui,'install(top+\'<section class="panel"><div class="form-heading"><h2>','install(top+autoPanel(sheet,row)+\'<section class="panel"><div class="form-heading"><h2>');
ui=replace(ui,'  function renderWatch(){',`  function changesPanel(){
    const notes=state.data.notices??[];
    return notes.length?'<section class="panel"><h2>What changed?</h2><p>Unreviewed filings compared with the prior-year period</p>'+notes.map(f=>
      '<p><a href="#reviews/'+esc(f.symbol)+'">'+esc(f.symbol)+' · '+esc(f.period)+'</a> · '+f.signals.map(s=>'<span class="'+(s.watch?'warn':'')+'">'+esc(s.label)+'</span>').join(' · ')+'</p>').join('')+'</section>':'';
  }
  function renderWatch(){`);
ui=replace(ui,"'<div class=\"market-grid\">'+cards","changesPanel()+'<div class=\"market-grid\">'+cards");
mkdirSync(dest);
for(const file of ['data.js','market.js','alerts.js','icons.js','valuation.js','push.js'])cpSync(resolve(source,file),resolve(dest,file));
for(const [file,value] of Object.entries({'research.js':research,'index.js':index,'ui.js':ui,'monitor.mjs':local('monitor.mjs')}))writeFileSync(resolve(dest,file),value);
