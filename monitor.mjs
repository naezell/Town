// Reuse fiscal-year facts only. Do not substitute quarterly or YTD amounts.
export function annualHistory(data,asOf){
 const pool=data.facts?.['us-gaap']??{};
 const periods=new Map();
 const fields={
  eps:['EarningsPerShareDiluted'],sales:['RevenueFromContractWithCustomerExcludingAssessedTax','Revenues','SalesRevenueNet'],
  cash:['NetCashProvidedByUsedInOperatingActivities'],capex:['PaymentsToAcquirePropertyPlantAndEquipment'],
  shares:['WeightedAverageNumberOfDilutedSharesOutstanding'],outstanding:['CommonStockSharesOutstanding'],
  equity:['StockholdersEquity'],income:['NetIncomeLoss'],debt:['LongTermDebtAndFinanceLeaseObligations','LongTermDebt']
 };
 for(const [name,tags] of Object.entries(fields)){
  const unit=name==='eps'?'USD/shares':['shares','outstanding'].includes(name)?'shares':'USD';
  for(const tag of tags)for(const fact of pool[tag]?.units?.[unit]??[]){
   if(!['10-K','10-K/A'].includes(fact.form)||!fact.filed||fact.filed>asOf||!Number.isFinite(fact.val))continue;
   const duration=(Date.parse(fact.end)-Date.parse(fact.start))/86400000;
   if(['equity','debt','outstanding'].includes(name)?!!fact.start:!(duration>=345&&duration<=385))continue;
   if(!periods.has(fact.end))periods.set(fact.end,{});
   const row=periods.get(fact.end);
   if(!row[name]||row[name].filed<fact.filed)row[name]=fact;
  }
 }
 return [...periods].filter(([,r])=>r.eps||r.sales||r.cash).sort(([a],[b])=>b.localeCompare(a)).slice(0,11).map(([end,r])=>{
  const fcf=r.cash&&r.capex&&r.cash.start===r.capex.start?r.cash.val-Math.abs(r.capex.val):null;
  const capital=r.equity?.val+r.debt?.val;
  return {end,eps:r.eps?.val??null,sales:r.sales?.val??null,fcf,
   book:r.outstanding?.val>0&&r.equity?r.equity.val/r.outstanding.val:null,
   fcfShare:fcf!==null&&r.shares?.val>0&&r.shares.start===r.cash.start?fcf/r.shares.val:null,
   proxy:capital>0&&r.income?r.income.val/capital:null,
   accession:r.eps?.accn??r.sales?.accn??r.cash?.accn};
 });
}
export function signals(metrics){
 const result=[];
 for(const [key,name] of Object.entries({rev:'Revenue',eps:'EPS',fcf:'Free cash flow',debt:'Debt',roic:'ROIC proxy'})){
  const x=metrics?.[key];
  if(!Number.isFinite(x?.current)||!Number.isFinite(x.prior)||x.current===x.prior)continue;
  const up=x.current>x.prior;
  const delta=key==='roic'?Math.abs((x.current-x.prior)*100).toFixed(1)+' pp':
   x.prior>0?Math.abs(100*(x.current/x.prior-1)).toFixed(1)+'%':'';
  result.push({label:name+(up?' up ':' down ')+delta,watch:key==='debt'?up:!up});
 }
 return result;
}
export function project(history,scenarios,valuation){
 return history.map(row=>({...row,values:Object.fromEntries(Object.entries(scenarios).map(([name,s])=>
  [name,valuation({...s,eps:row.eps>0?row.eps:null,fcfShare:row.fcfShare>0?row.fcfShare:null})]))}));
}
