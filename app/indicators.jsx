'use client';
import {useCallback,useEffect,useState} from 'react';
import {Download,Upload,FileSpreadsheet,Clock3,CheckCircle2} from 'lucide-react';
import {parseCsv,workbookRows,downloadFile,exportWorkbook} from '../lib/transfer';
import {INDICATORS,indicatorRows,indicatorCsv,parseIndicators,dateRangeFromName,periodIsValid} from '../lib/indicators';
export async function readIndicatorFile(file){
 if(file.size>5*1024*1024)throw Error('Envie um arquivo de até 5 MB.');
 const n=file.name.toLowerCase();
 const rows=n.endsWith('.csv')?parseCsv(await file.text()):n.endsWith('.xlsx')?await workbookRows(file):n.endsWith('.json')?JSON.parse(await file.text()):null;
 if(!rows)throw Error('Formato aceito: CSV, XLSX ou JSON.');
 return {name:file.name,metrics:parseIndicators(rows),...dateRangeFromName(file.name)};
}
const dateNow=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day};
const showDate=date=>date?new Date(date.length===10?date+'T12:00:00':date).toLocaleDateString('pt-BR'):'—';
const display=(metrics,key)=>metrics?.[key]==null?'—':key==='completion_rate'?String(metrics[key]).replace('.',',')+'%':Number(metrics[key]).toLocaleString('pt-BR');
async function historyRequest(action,data={}){
 const opts=action==='list'?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,data})};
 const res=await fetch('/api/indicators',{credentials:'same-origin',cache:'no-store',...opts});const body=await res.json().catch(()=>({}));
 if(!res.ok)throw Error(body.error||'Não foi possível acessar os indicadores.');return body;
}
export function IndicatorHistory({canTransfer,currentMetrics,currentPeriod,incoming,refresh,onImported}){
 const [history,H]=useState([]),[prepared,P]=useState(incoming||null),[selected,S]=useState(null),[format,F]=useState('csv'),[busy,B]=useState(false),[error,E]=useState(''),[message,M]=useState(''),[liveFrom,LF]=useState(dateNow().slice(0,7)+'-01'),[liveTo,LT]=useState(dateNow());
 const load=useCallback(async()=>{try{H(await historyRequest('list'))}catch(e){E(e.message)}},[refresh]);
 useEffect(()=>{load()},[load]);
 useEffect(()=>{if(incoming){P(incoming);E('');M('')}},[incoming]);
 function setDate(k,v){P(old=>({...old,[k]:v}))}
 async function read(e){const f=e.target.files?.[0];e.target.value='';if(!f)return;P(null);E('');M('');B(true);try{P(await readIndicatorFile(f))}catch(e){E(e.message)}finally{B(false)}}
 async function save(){
  if(!prepared||!periodIsValid(prepared.from,prepared.to)){E('Informe as datas inicial e final do período.');return}
  B(true);E('');M('');try{
   const r=await historyRequest('import',{from:prepared.from,to:prepared.to,source_name:prepared.name,metrics:prepared.metrics});
   P(null);M(r.duplicate?'Este arquivo já está no histórico. Nenhuma duplicata foi criada.':'Indicadores importados e preservados no histórico.');
   await load();onImported?.();
  }catch(e){E(e.message)}finally{B(false)}
 }
 async function download(metrics,from,to,template=false){
  B(true);E('');try{
   const name=template?'indicadores-modelo':'indicadores-'+from+'-'+to;
   const rows=indicatorRows(metrics,template);
   if(format==='xlsx')await exportWorkbook(['indicador','valor'],rows,name);
   else if(format==='json')downloadFile(JSON.stringify(rows,null,2),'application/json',name+'.json');
   else downloadFile(indicatorCsv(metrics,template),'text/csv;charset=utf-8',name+'.csv');
  }catch(e){E(e.message)}finally{B(false)}
 }
 async function downloadLive(){
  const from=currentPeriod?.from||liveFrom,to=currentPeriod?.to||liveTo;
  if(!periodIsValid(from,to)){E('Informe um período válido.');return}
  B(true);E('');try{const res=await fetch('/api/workspace?'+new URLSearchParams({action:'dashboard',from,to}),{credentials:'same-origin',cache:'no-store'});const d=await res.json();if(!res.ok)throw Error(d.error||'Falha ao calcular os indicadores.');const metrics=Object.fromEntries(INDICATORS.map(([key])=>[key,key==='completion_rate'?(d.tasks_created?Math.round(d.tasks_done/d.tasks_created*100):null):d[key]??null]));await download(metrics,from,to)}catch(e){E(e.message)}finally{B(false)}
 }
 const snapshot=history.find(h=>h.id===selected);
 const canCompare=!!(snapshot&&currentMetrics&&currentPeriod&&snapshot.period_start===currentPeriod.from&&snapshot.period_end===currentPeriod.to);
 return <article className="v2-card kpi-history">
 <div className="table-title"><div><h3><Clock3/> Histórico de indicadores</h3><p>Importe a consolidação de um período no formato indicador/valor. Os dados históricos não substituem a carteira atual do CRM.</p></div></div>
 {error&&<p className="error" role="alert">{error}</p>}{message&&<p className="success-note" role="status"><CheckCircle2 size={17}/>{message}</p>}
 {canTransfer&&<div className="v2-grid indicator-actions">
 <div><h3><Upload/> Importar indicadores</h3><label className="file-control">Selecionar CSV, Excel ou JSON<input type="file" accept=".csv,.xlsx,.json" onChange={read} disabled={busy}/></label><p className="hint">Colunas: indicador e valor. O período é reconhecido no nome quando o arquivo segue o padrão do CRM.</p></div>
 <div><h3><Download/> Exportar indicadores</h3><label>Formato<select value={format} onChange={e=>F(e.target.value)}><option value="csv">CSV · indicador;valor</option><option value="xlsx">Excel (.xlsx)</option><option value="json">JSON (.json)</option></select></label>
 <>{!currentPeriod&&<div className="form-grid"><label>De<input type="date" value={liveFrom} onChange={e=>LF(e.target.value)}/></label><label>Até<input type="date" value={liveTo} onChange={e=>LT(e.target.value)}/></label></div>}</><div className="actions"><button disabled={busy} onClick={()=>currentMetrics&&currentPeriod?download(currentMetrics,currentPeriod.from,currentPeriod.to):downloadLive()}><Download/> Exportar painel atual</button><button className="secondary" disabled={busy} onClick={()=>download({},'','',true)}><FileSpreadsheet/> Baixar modelo</button></div></div>
 </div>}
 {prepared&&canTransfer&&<div className="indicator-preview"><h3>Conferir importação</h3><p>{prepared.name}</p><div className="form-grid"><label>Período inicial<input type="date" value={prepared.from} onChange={e=>setDate('from',e.target.value)} required/></label><label>Período final<input type="date" value={prepared.to} onChange={e=>setDate('to',e.target.value)} required/></label></div><div className="overflow"><table><thead><tr><th>Indicador</th><th>Valor</th></tr></thead><tbody>{indicatorRows(prepared.metrics).map(r=><tr key={r.indicador}><td>{r.indicador}</td><td>{r.valor===''?'Não informado':r.valor}</td></tr>)}</tbody></table></div><div className="actions"><button className="secondary" onClick={()=>P(null)}>Cancelar</button><button disabled={busy} onClick={save}><Upload/> Confirmar importação</button></div></div>}
 <div className="overflow"><table><thead><tr><th>Período</th><th>Arquivo de origem</th><th>Importado em</th><th>Ações</th></tr></thead><tbody>{history.map(h=><tr key={h.id}><td>{showDate(h.period_start)} a {showDate(h.period_end)}</td><td>{h.source_name}</td><td>{showDate(h.imported_at)}</td><td><button className="secondary" onClick={()=>S(h.id)}>Ver indicadores</button>{canTransfer&&<button className="row-action" title="Exportar período" aria-label="Exportar período" disabled={busy} onClick={()=>download(h.metrics,h.period_start,h.period_end)}><Download/></button>}</td></tr>)}</tbody></table></div>{!history.length&&<p className="empty">Nenhum período importado.</p>}
 {snapshot&&<div className="indicator-preview"><div className="table-title"><h3>{showDate(snapshot.period_start)} – {showDate(snapshot.period_end)}</h3><button className="secondary" onClick={()=>S(null)}>Fechar</button></div><div className="overflow"><table><thead><tr><th>Indicador</th><th>Importado</th>{canCompare&&<th>Atual no painel</th>}</tr></thead><tbody>{INDICATORS.filter(([k])=>Object.hasOwn(snapshot.metrics,k)||canCompare).map(([key,name])=><tr key={key}><td>{name}</td><td>{display(snapshot.metrics,key)}</td>{canCompare&&<td>{display(currentMetrics,key)}</td>}</tr>)}</tbody></table></div>{canTransfer&&<div className="actions"><button className="secondary" disabled={busy} onClick={()=>download(snapshot.metrics,snapshot.period_start,snapshot.period_end)}><Download/> Exportar período</button></div>}</div>}
 </article>
}
