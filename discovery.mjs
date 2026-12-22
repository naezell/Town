import {annualHistory} from './monitor.mjs';
export function directory({fields,data}){
 const companies=new Map();
 for(const raw of data){
  const [cik,company,ticker,exchange]=['cik','name','ticker','exchange'].map(k=>raw[fields.indexOf(k)]);
  if(!exchange||!Number.isSafeInteger(+cik)||+cik<1||!ticker||!company)continue;
  const old=companies.get(+cik);
  if(!old||ticker.length<old.ticker.length)companies.set(+cik,{cik:+cik,company,ticker});
 }
 return [...companies.values()].sort((a,b)=>a.cik-b.cik);
}
export function screen(rows,now){
 const latest=rows[0],base=rows[3]
 if(!latest||!base)return {score:-1,reason:'Fewer than four annual reports'};
 if((now-Date.parse(latest.end))/86400000>550)return {score:-1,reason:'Stale annual data'};
 const period=rows.slice(0,4);
 if(period.slice(1).some((r,i)=>Math.abs((Date.parse(period[i].end)-Date.parse(r.end))/86400000-365)>20))return {score:-1,reason:'Missing fiscal year'};
 const metrics={}
 for(const key of ['sales','eps','book','fcf']){
  metrics[key]=period.every(r=>Number.isFinite(r[key])&&r[key]>0)?(latest[key]/base[key])**(1/3)-1:null
 }
 metrics.proxy=period.slice(0,3).every(r=>Number.isFinite(r.proxy))?period.slice(0,3).reduce((n,r)=>n+r.proxy,0)/3:null
 const values=Object.values(metrics)
 return {end:latest.end,metrics,coverage:values.filter(Number.isFinite).length,score:values.filter(x=>x!=null&&x>=.10-1e-10).length}
}
export async function discover(env,now,request=fetch){
 const db=env.DB,checked=now.toISOString()
 if(!env.SEC_CONTACT)return
 const read=async url=>{
  await new Promise(r=>setTimeout(r,250))
  const res=await request(url,{headers:{'User-Agent':'Town Research '+env.SEC_CONTACT,Accept:'application/json'},signal:AbortSignal.timeout(10000)})
  if(!res.ok)throw Error('SEC HTTP '+res.status)
  return res.json()
 }
 const cursor=await db.prepare('SELECT * FROM discovery_cursor WHERE id=1').first()
 let current=0,pos=cursor?.after_cik??0,total=cursor?.total??0,message=''
 try{
  const all=directory(await read('https://www.sec.gov/files/company_tickers_exchange.json'))
  if(!all.length)throw Error('Empty directory')
  total=all.length
  if(pos>=all.at(-1).cik)pos=0
  for(const c of all.filter(x=>x.cik>pos).slice(0,4)){
   current=c.cik
   const id=String(c.cik).padStart(10,'0')
   const submission=await read('https://data.sec.gov/submissions/CIK'+id+'.json')
   let result={score:-1,reason:'No recent US 10-K'}
   if(submission.filings?.recent?.form?.includes('10-K')){
    const facts=await read('https://data.sec.gov/api/xbrl/companyfacts/CIK'+id+'.json')
    result=screen(annualHistory(facts,checked.slice(0,10)),now)
   }
   await db.prepare('INSERT OR REPLACE INTO discovery VALUES (?,?,?,?,?,?,?)')
    .bind(c.cik,c.ticker,c.company,submission.sicDescription||'Unclassified',checked,result.score,JSON.stringify(result)).run()
   pos=c.cik
  }
 }catch(e){
  message=/^SEC HTTP \d+$/.test(e.message)?e.message:'Source unavailable'
  if(message==='SEC HTTP 404'&&current){
   // Skip only a missing issuer, never a failed directory.
   pos=current;message+=' · skipped issuer '+current
  }
 }
 await db.prepare('INSERT OR REPLACE INTO discovery_cursor VALUES (1,?,?,?,?)').bind(pos,checked,total,message).run()
}
export async function candidates(db){
 const cursor=await db.prepare('SELECT * FROM discovery_cursor WHERE id=1').first()
 const rows=await db.prepare('SELECT * FROM discovery ORDER BY score DESC,checked DESC LIMIT 15000').all()
 return {cursor,rows:rows.results.map(x=>({...x,result:JSON.parse(x.result)}))}
}
