'use client';
import {useMemo,useState,useEffect} from 'react';
import {Search,ExternalLink,Copy,Download,FileText,AlertTriangle} from 'lucide-react';
import {csvString,downloadFile} from '../lib/transfer';
const digits=v=>String(v||'').replace(/\D/g,'');
const formatCNJ=v=>{const d=digits(v);return d.length===20?d.slice(0,7)+'-'+d.slice(7,9)+'.'+d.slice(9,13)+'.'+d[13]+'.'+d.slice(14,16)+'.'+d.slice(16):String(v||'')};
const normalize=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const dateToISO=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const showDate=s=>s?s.split('-').reverse().join('/'):'—';
const statuses={encerrado:'Encerrado no CRM',aguardando:'Aguardando revisão',em_andamento:'Em andamento',suspenso:'Suspenso'};
export function CnjConsultation({rows,initialNumber,loading}){
 const today=new Date(),[from,F]=useState(dateToISO(new Date(today.getFullYear(),today.getMonth(),1))),[to,T]=useState(dateToISO(today)),[query,Q]=useState(initialNumber||''),[status,S]=useState('all'),[selected,SEL]=useState(initialNumber||''),[page,P]=useState(0),[message,M]=useState('');
 const names=useMemo(()=>new Map(rows.clients.map(c=>[c.id,c.name])),[rows.clients]);
 const matches=useMemo(()=>rows.processes.filter(p=>{
  if(status!=='all'&&p.status!==status)return false;
  const term=normalize(query),num=digits(query);
  return !term||normalize(p.process_number).includes(term)||normalize(names.get(p.client_id)).includes(term)||(num.length>=4&&digits(p.process_number).includes(num));
 }),[rows.processes,names,query,status]);
 useEffect(()=>P(0),[query,status]);
 useEffect(()=>{if(initialNumber){Q(initialNumber);SEL(initialNumber)}},[initialNumber]);
 const validDate=!!from&&!!to&&from<=to;
 const validNumber=digits(selected).length===20;
 const eligible=matches.filter(p=>digits(p.process_number).length===20);
 const invalid=matches.length-eligible.length;
 async function copy(text){try{await navigator.clipboard.writeText(text);M('Dados copiados.') }catch{M('Selecione e copie manualmente.')}}
 function download(){
  const records=eligible.map(p=>({numero_cnj:formatCNJ(p.process_number),inicio:from,fim:to,status_crm:statuses[p.status]||p.status}));
  downloadFile(csvString(records,['numero_cnj','inicio','fim','status_crm']),'text/csv;charset=utf-8','consulta-cnj-'+from+'-'+to+'.csv');
 }
 return <section className="v2-section"><div className="heading"><div><h1><FileText/> Consulta CNJ</h1><p>Prepare consultas judiciais por número do processo e intervalo de datas.</p></div></div>
 <article className="v2-card form-card"><h3>Período de publicação</h3><div className="form-grid"><label>Data inicial<input type="date" value={from} onChange={e=>F(e.target.value)}/></label><label>Data final<input type="date" value={to} onChange={e=>T(e.target.value)}/></label></div>{!validDate&&<p className="error">Selecione um intervalo de datas válido.</p>}<p>O período se refere à disponibilização de comunicações no DJEN, não à data de cadastro no CRM. A consulta assistida abre o portal oficial para você aplicar esses filtros.</p></article>
 <article className="v2-card form-card"><h3>Selecione um processo da carteira</h3><div className="form-grid"><label>Busca por processo ou cliente<input value={query} onChange={e=>Q(e.target.value)} placeholder="Número CNJ ou nome"/></label><label>Situação no CRM<select value={status} onChange={e=>S(e.target.value)}><option value="all">Todas</option>{Object.entries(statuses).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div>
 {loading?<p>Carregando carteira...</p>:<><div className="cnj-totals"><b>{matches.length} processo(s)</b><span>{eligible.length} com 20 dígitos</span>{invalid>0&&<span className="cnj-warning">{invalid} para conferência do número</span>}</div><div className="overflow"><table><thead><tr><th>Processo</th><th>Cliente</th><th>Situação</th><th>Ação</th></tr></thead><tbody>{matches.slice(page*25,page*25+25).map(p=><tr key={p.id}><td>{p.process_number||'Sem número'}</td><td>{names.get(p.client_id)||'—'}</td><td>{statuses[p.status]||p.status}{digits(p.process_number).length!==20&&<span className="cell-detail cnj-warning">Conferir número</span>}</td><td><button className="secondary" onClick={()=>{SEL(p.process_number||'');M('')}}>Selecionar</button></td></tr>)}</tbody></table></div>
 {matches.length===0&&<p>Nenhum processo localizado.</p>}{matches.length>25&&<div className="pager"><button className="secondary" disabled={page<=0} onClick={()=>P(v=>v-1)}>Anterior</button><span>Página {page+1} de {Math.ceil(matches.length/25)}</span><button className="secondary" disabled={(page+1)*25>=matches.length} onClick={()=>P(v=>v+1)}>Próxima</button></div>}</>}
 <div className="actions"><button type="button" className="secondary" disabled={!validDate||!eligible.length||loading} onClick={download}><Download/> Exportar fila para consulta (CSV)</button></div></article>
 <article className="v2-card form-card"><h3>Consulta assistida no DJEN</h3><label>Número selecionado<input value={selected} onChange={e=>SEL(e.target.value)} placeholder="Selecione na lista acima"/></label>{selected&&!validNumber&&<p className="error"><AlertTriangle/> O número não possui 20 dígitos. Confira o cadastro antes da consulta.</p>}<div className="cnj-summary"><span>Período</span><strong>{showDate(from)} a {showDate(to)}</strong></div><div className="actions"><button type="button" className="secondary" onClick={()=>copy(digits(selected))} disabled={!validNumber}><Copy/> Copiar CNJ</button><button type="button" className="secondary" onClick={()=>copy('CNJ: '+selected+'\nDisponibilização: '+showDate(from)+' a '+showDate(to))} disabled={!validDate||!validNumber}><Copy/> Copiar filtros</button><a className="cnj-link" href="https://comunica.pje.jus.br/" target="_blank" rel="noopener noreferrer"><ExternalLink/> Abrir portal DJEN</a></div>{message&&<p className="success-note" role="status">{message}</p>}<p>Na página oficial, informe o número do processo e o intervalo de disponibilização. Confira o teor da publicação e os autos antes de registrar um resultado definitivo ou prazo.</p><a href="https://www.cnj.jus.br/sistemas/datajud/api-publica/" target="_blank" rel="noopener noreferrer">DataJud — fonte complementar de movimentações</a><p>Consulta assistida. A integração automática em lote e a leitura de novas publicações ainda não estão habilitadas.</p></article></section>
}
