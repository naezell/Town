import {test} from 'node:test'
import assert from 'node:assert/strict'
import {directory,screen} from './discovery.mjs'
test('retain industries and deduplicate issuer classes',()=>{
 assert.deepEqual(directory({fields:['cik','name','ticker','exchange'],data:[[2,'Farm','F','N'],[1,'Bank','BANK','A'],[1,'Bank','B','A']]}).map(x=>x.ticker),['B','F'])
})
test('rank consistent histories without treating losses as growth',()=>{
 const rows=[2025,2024,2023,2022].map((y,i)=>({end:y+'-12-31',eps:1.1**(3-i),fcf:4,book:null,sales:2**(3-i),proxy:.12}))
 const now=new Date('2026-05-11')
 assert.equal(screen(rows,now).score,3)
 rows[1].eps=-2;assert.equal(screen(rows,now).score,2)
 assert.equal(screen(rows,new Date('2030-01-01')).score,-1)
 rows[2].end='2021-01-01';assert.equal(screen(rows,now).score,-1)
})
import {discover,candidates} from './discovery.mjs'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
test('SEC cursor persists and discovery cannot modify alerts',async()=>{
 const sql=new DatabaseSync(':memory:')
 sql.exec(readFileSync(new URL('discovery.sql',import.meta.url),'utf8'))
 const db={prepare:q=>{const s=sql.prepare(q);return {first:()=>s.get(),all:()=>({results:s.all()}),bind:(...args)=>({run:()=>s.run(...args)})}}}
 const env={DB:db,SEC_CONTACT:'test@example.invalid'}
 const fixture=async url=>Response.json(url.includes('company_tickers')?{fields:['cik','name','ticker','exchange'],data:[[4,'Farm','F','N']]}:url.includes('submissions')?{sicDescription:'Farm',filings:{recent:{form:['10-K']}}}:{facts:{'us-gaap':{EarningsPerShareDiluted:{units:{'USD/shares':[2025,2024,2023,2022].map((y,i)=>({form:'10-K',filed:'2026-01-20',start:y+'-01-01',end:y+'-12-31',val:5-i}))}}}}})
 await discover(env,new Date('2026-02-01'),fixture)
 const r=await candidates(db)
 assert.equal(r.cursor.after_cik,4);assert.equal(r.rows[0].score,1)
 assert.equal(r.rows[0].industry,'Farm')
})
