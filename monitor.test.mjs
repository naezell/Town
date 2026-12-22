import {test} from 'node:test';
import assert from 'node:assert/strict';
import {annualHistory,project,signals} from './monitor.mjs';
const fact=(val,form='10-K',filed='2026-02-01')=>({val,form,filed,start:'2025-01-01',end:'2025-12-31'});
const data={facts:{'us-gaap':{
 EarningsPerShareDiluted:{units:{'USD/shares':[fact(2),fact(6,'10-Q'),fact(8,'10-K/A','2026-04-01')]}},
 NetCashProvidedByUsedInOperatingActivities:{units:{USD:[fact(70)]}},
 PaymentsToAcquirePropertyPlantAndEquipment:{units:{USD:[fact(-20)]}},
 WeightedAverageNumberOfDilutedSharesOutstanding:{units:{shares:[fact(10)]}}
}}};
test('annual amounts respect dates and share units',()=>{
 const [row]=annualHistory(data,'2026-02-02');
 assert.equal(row.eps,2);assert.equal(row.fcfShare,5);assert.equal(row.book,null);
 assert.equal(annualHistory(data,'2026-05-01')[0].eps,8);
 assert.equal(annualHistory({},'2026-05-01').length,0);
});
test('no false target from losses or missing values',()=>{
 const base={eps:10,fcfShare:1};
 const result=project([{eps:-2}],{base},s=>s);
 assert.equal(result[0].values.base.eps,null);assert.equal(result[0].values.base.fcfShare,null);assert.equal(base.eps,10);
});
test('flags debt increases and declines without dividing by zero',()=>{
 const items=signals({eps:{current:-1,prior:0},debt:{current:105,prior:100},rev:{current:110,prior:100}});
 assert.deepEqual(items.map(x=>x.watch),[false,true,true]);
 assert.doesNotMatch(JSON.stringify(items),/Infinity|NaN/);
});
