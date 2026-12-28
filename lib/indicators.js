import {parseCsv,csvString} from './transfer.js';

export const INDICATORS=[
 ['clients_total','Carteira de clientes'],
 ['clients_new','Novos clientes no período'],
 ['tasks_open','Tarefas em aberto'],
 ['tasks_overdue','Tarefas vencidas'],
 ['processes_active','Processos ativos'],
 ['processes_overdue','Processos com prazo vencido'],
 ['deadlines_week','Prazos nos próximos 7 dias'],
 ['activities_period','Atendimentos no período'],
 ['completion_rate','Taxa de conclusão (tarefas criadas no período)']
];
const canonical=s=>String(s??'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');
const labels=new Map(INDICATORS.flatMap(([key,label])=>[[canonical(key),key],[canonical(label),key]]));
export function isIndicatorRows(rows){
 return Array.isArray(rows)&&rows.length>0&&Object.keys(rows[0]||{}).map(canonical).includes('indicador')&&Object.keys(rows[0]||{}).map(canonical).includes('valor')
}
export function parseIndicators(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>INDICATORS.length)throw Error('Informe de 1 a 9 indicadores no arquivo.');
 const metrics={};
 for(const [index,row] of rows.entries()){
  if(!row||typeof row!=='object'||Array.isArray(row))throw Error('Linha '+(index+2)+' inválida.');
  const fields=Object.fromEntries(Object.entries(row).map(([k,v])=>[canonical(k),v]));
  if(Object.keys(fields).length!==2||!Object.hasOwn(fields,'indicador')||!Object.hasOwn(fields,'valor'))throw Error('Use somente as colunas indicador e valor.');
  const key=labels.get(canonical(fields.indicador));
  if(!key)throw Error('Indicador desconhecido na linha '+(index+2)+': '+String(fields.indicador));
  if(Object.hasOwn(metrics,key))throw Error('Indicador repetido: '+String(fields.indicador));
  const raw=String(fields.valor??'').trim();
  if(!raw){metrics[key]=null;continue}
  if(key==='completion_rate'){
   if(!/^\d+(?:[.,]\d+)?%?$/.test(raw))throw Error('A taxa de conclusão deve ser de 0 a 100%.');
   const n=Number(raw.replace('%','').replace(',','.'));
   if(!Number.isFinite(n)||n<0||n>100)throw Error('A taxa de conclusão deve ser de 0 a 100%.');
   metrics[key]=n;
  }else{
   // Aceita 1.000 ou 1000; não arredonda valores fracionários.
   const s=/^\d{1,3}(?:\.\d{3})+$/.test(raw)?raw.replaceAll('.',''):raw;
   if(!/^\d+$/.test(s)||Number(s)>1000000000)throw Error('Valor inteiro não negativo esperado na linha '+(index+2)+'.');
   metrics[key]=Number(s);
  }
 }
 return metrics;
}
export function parseIndicatorCsv(text){return parseIndicators(parseCsv(text))}
export function indicatorRows(metrics,all=false){
 return INDICATORS.filter(([k])=>all||Object.hasOwn(metrics,k)).map(([key,indicador])=>({indicador,valor:metrics[key]==null?'':key==='completion_rate'?String(metrics[key])+'%':String(metrics[key])}));
}
export function indicatorCsv(metrics,all=false){return csvString(indicatorRows(metrics,all),['indicador','valor'])}
export function validDate(s){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
 const d=new Date(s+'T00:00:00Z');return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===s;
}
export function dateRangeFromName(name){
 const m=String(name).match(/^indicadores-(\d{4}-\d{2}-\d{2})-(\d{4}-\d{2}-\d{2})(?:\.[a-z0-9]+)?$/i);
 return m&&validDate(m[1])&&validDate(m[2])&&m[1]<=m[2]?{from:m[1],to:m[2]}:{from:'',to:''};
}
export function periodIsValid(from,to){return validDate(from)&&validDate(to)&&from<=to}
