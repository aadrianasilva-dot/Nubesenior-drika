'use client';
import {useEffect,useState,useCallback,useRef} from 'react';
import {BarChart3,Users,Clock3,FileText,ListTodo,Activity,Download,Upload,ShieldCheck,Plus,RefreshCw,Printer,FileSpreadsheet,FolderOpen,Pencil,KeyRound,Trash2,CheckCircle2,AlertTriangle} from 'lucide-react';
import {IndicatorHistory} from './indicators';
import {isIndicatorRows,parseIndicators,dateRangeFromName,INDICATORS} from '../lib/indicators';
import {csvString,parseCsv,normalizeRows,downloadFile,workbookRows,exportWorkbook} from '../lib/transfer';
export async function workspace(action,data={},write=false){
 const options=write?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,data})}:{};
 const query=write?'':'?'+new URLSearchParams({action,...data});
 const r=await fetch('/api/workspace'+query,{...options,credentials:'same-origin',cache:'no-store'});
 const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Falha na operação.');return j;
}
const friendly={admin:'Administradora',gestor:'Gestor',operador:'Operador',novo:'Novo',em_andamento:'Em andamento',aguardando:'Aguardando',finalizado:'Finalizado',arquivado:'Arquivado',pendente:'Pendente',concluida:'Concluída',cancelada:'Cancelada',whatsapp:'WhatsApp',email:'E-mail',procon:'PROCON',reclame_aqui:'Reclame Aqui',telefone:'Telefone',naj:'NAJ',interno:'Interno',outro:'Outro','user-create':'Conta criada','user-update':'Acesso alterado','user-reset':'Senha redefinida'};
const label=v=>friendly[v]||String(v??'—').replaceAll('_',' ');
const date=v=>v?new Date(String(v).length===10?v+'T12:00:00':v).toLocaleDateString('pt-BR'):'—';
function today(){const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day}
function Notice({error,message}){return error?<p className="error" role="alert">{error}</p>:message?<p className="success-note" role="status"><CheckCircle2 size={17}/>{message}</p>:null}
function Section({title,subtitle,children,action}){return <div className="v2-section"><div className="heading"><div><h1>{title}</h1><p>{subtitle}</p></div>{action}</div>{children}</div>}
const KPI=[
 ['clients_total','Carteira de clientes',Users],['clients_new','Novos clientes no período',Users],['tasks_open','Tarefas em aberto',ListTodo],['tasks_overdue','Tarefas vencidas',Clock3],['processes_active','Processos ativos',FileText],['processes_overdue','Processos com prazo vencido',AlertTriangle],['deadlines_week','Prazos nos próximos 7 dias',Clock3],['activities_period','Atendimentos no período',Activity]
];
function Bars({title,values={}}){const items=Object.entries(values).sort((a,b)=>b[1]-a[1]),max=Math.max(1,...items.map(x=>x[1]));return <article className="v2-card chart-card"><h3>{title}</h3>{items.length?items.map(([name,count])=><div className="chart-line" key={name}><div><span>{label(name)}</span><b>{count}</b></div><div className="bar-track"><span style={{width:(count/max*100)+'%'}}/></div></div>):<p className="empty">Nenhum dado no período.</p>}</article>}
export function Dashboard({refresh,rows,onCreate,access}){
 const [from,F]=useState(today().slice(0,7)+'-01'),[to,T]=useState(today()),[data,D]=useState(null),[error,E]=useState(''),[loading,L]=useState(false);
 const requestSeq=useRef(0);
 const load=useCallback(async()=>{const seq=++requestSeq.current;L(true);E('');D(null);try{const result=await workspace('dashboard',{from,to});if(seq===requestSeq.current)D(result)}catch(e){if(seq===requestSeq.current){E(e.message);D(null)}}finally{if(seq===requestSeq.current)L(false)}},[from,to,refresh]);
 useEffect(()=>{load()},[load]);
 const total=data?.tasks_created||0,done=data?.tasks_done||0,rate=total?Math.round(done/total*100):null;
 return <Section title="Painel de indicadores" subtitle="Carteira, atividade operacional e prazos do seu espaço de trabalho." action={<button onClick={()=>onCreate('clients')}><Plus/> Novo cliente</button>}>
 <div className="v2-card period-filter"><label>De<input type="date" value={from} onChange={e=>F(e.target.value)}/></label><label>Até<input type="date" value={to} onChange={e=>T(e.target.value)}/></label><button className="secondary" onClick={load} disabled={loading}><RefreshCw/> Atualizar</button><p>Indicadores de carteira e prazos representam a situação atual. Cadastros respeitam a data de registro no CRM (inclusive importações históricas, não novos contratos); atividades respeitam a data informada, inclusive análises e contatos não confirmados.</p></div>
 <Notice error={error}/>{loading&&!data?<p>Calculando indicadores...</p>:data&&<>
 <div className="metrics kpi-grid">{KPI.map(([key,name,Icon])=><article key={key} className={key.endsWith('overdue')&&data[key]>0?'kpi-alert':''}><Icon/><small>{name}</small><strong>{data[key]??0}</strong></article>)}</div>
 <div className="v2-card completion-card"><div><h3>Conclusão das tarefas criadas no período</h3><p>{done} concluídas de {total} tarefas cadastradas no período.</p></div><strong>{rate===null?'—':rate+'%'}</strong><div className="bar-track"><span style={{width:(rate||0)+'%'}}/></div></div>
 <div className="v2-grid"><Bars title="Carteira por status" values={data.client_status}/><Bars title="Tarefas por status" values={data.task_status}/><Bars title="Atendimentos por canal" values={data.channels}/><Bars title="Atendimentos por mês" values={Object.fromEntries((data.months||[]).map(m=>[m.month_key,m.total]))}/></div>
 
 </>}
 <IndicatorHistory canTransfer={!!access?.can_transfer} currentMetrics={data?Object.fromEntries(INDICATORS.map(([key])=>[key,key==='completion_rate'?rate:data[key]??null])):null} currentPeriod={{from,to}} refresh={refresh}/>
 <div className="v2-grid"><article className="v2-card"><h3>Próximas tarefas</h3>{(rows.tasks||[]).filter(t=>['pendente','em_andamento'].includes(t.status)).sort((a,b)=>(a.due_date||'9999').localeCompare(b.due_date||'9999')).slice(0,5).map(r=><div className="recent" key={r.id}><b>{r.title}</b><small>{date(r.due_date)} · {label(r.status)}</small></div>)}{!rows.tasks?.some(t=>['pendente','em_andamento'].includes(t.status))&&<p className="empty">Nenhuma tarefa pendente.</p>}</article><article className="v2-card"><h3>Atividades recentes</h3>{(rows.activities||[]).slice(0,5).map(r=><div className="recent" key={r.id}><b>{r.subject}</b><small>{label(r.channel)} · {date(r.contacted_at)}</small></div>)}{!rows.activities?.length&&<p className="empty">Nenhuma atividade registrada.</p>}</article></div>
 </Section>
}
export function UserManagement({refresh}){
 const [users,U]=useState([]),[audit,A]=useState([]),[form,F]=useState(null),[error,E]=useState(''),[message,M]=useState(''),[busy,B]=useState(false);
 const load=useCallback(async()=>{try{const [u,a]=await Promise.all([workspace('users-list'),workspace('audit-list')]);U(u);A(a)}catch(e){E(e.message)}},[refresh]);
 useEffect(()=>{load()},[load]);
 function start(mode,user={}){E('');M('');F({mode,id:user.id||'',display_name:user.display_name||'',email:user.email||'',role:user.role||'operador',is_active:user.is_active??true,password:'',confirm:''})}
 function set(k,v){F(old=>({...old,[k]:v}))}
 async function submit(e){
  e.preventDefault();E('');M('');
  if(form.mode!=='edit'&&(form.password!==form.confirm||form.password.length<12||!/[a-z]/i.test(form.password)||!/[0-9]/.test(form.password)||new TextEncoder().encode(form.password).length>72)){E('As senhas devem coincidir e conter de 12 a 72 bytes, com letras e números.');return}
  if(form.mode==='edit'&&!form.is_active&&!window.confirm('Bloquear esta conta e encerrar suas sessões?'))return;
  if(form.mode==='reset'&&!window.confirm('Redefinir a senha e encerrar as sessões desta conta?'))return;
  B(true);try{
   if(form.mode==='create')await workspace('user-create',{display_name:form.display_name,email:form.email,role:form.role,password:form.password},true);
   else if(form.mode==='reset')await workspace('user-reset',{id:form.id,password:form.password},true);
   else await workspace('user-update',{id:form.id,display_name:form.display_name,role:form.role,is_active:form.is_active},true);
   F(null);M('Operação concluída. A nova senha é exigida no primeiro acesso quando aplicável.');await load()
  }catch(e){E(e.message)}finally{B(false)}
 }
 return <Section title="Gestão de usuários" subtitle="Contas, acesso e perfis da equipe." action={<button onClick={()=>start('create')}><Plus/> Novo usuário</button>}>
 <div className="v2-card role-info"><ShieldCheck/><div><b>Perfis de acesso</b><p>Administradora: gerencia contas. Gestor: opera o CRM e importa/exporta dados. Operador: registros, documentos e indicadores próprios. Cada conta mantém seu espaço particular.</p></div></div>
 <Notice error={error} message={message}/>
 {form&&<form className="v2-card form-card" onSubmit={submit}><h3>{form.mode==='create'?'Cadastrar usuário':form.mode==='edit'?'Editar acesso':'Redefinir senha'}</h3>
 {form.mode!=='reset'?<div className="form-grid"><label>Nome<input value={form.display_name} onChange={e=>set('display_name',e.target.value)} required maxLength={180}/></label><label>E-mail<input type="email" value={form.email} onChange={e=>set('email',e.target.value)} required disabled={form.mode==='edit'}/></label><label>Perfil<select value={form.role} onChange={e=>set('role',e.target.value)}><option value="gestor">Gestor</option><option value="operador">Operador</option></select></label>{form.mode==='edit'&&<label>Situação<select value={String(form.is_active)} onChange={e=>set('is_active',e.target.value==='true')}><option value="true">Ativa</option><option value="false">Bloqueada</option></select></label>}</div>:<p>Conta: <b>{form.email}</b></p>}
 {form.mode!=='edit'&&<div className="form-grid"><label>Senha provisória<input type="password" autoComplete="new-password" minLength={12} value={form.password} onChange={e=>set('password',e.target.value)} required/></label><label>Confirmar senha<input type="password" autoComplete="new-password" minLength={12} value={form.confirm} onChange={e=>set('confirm',e.target.value)} required/></label><p className="hint">A senha é armazenada apenas como hash. A pessoa deverá alterá-la ao entrar.</p></div>}
 <div className="actions"><button type="button" className="secondary" onClick={()=>F(null)}>Cancelar</button><button disabled={busy}>{busy?'Salvando...':'Confirmar'}</button></div></form>}
 <article className="table-card"><div className="table-title"><h3>Usuários cadastrados</h3><span>{users.length} contas</span></div><div className="overflow"><table><thead><tr><th>Nome / e-mail</th><th>Perfil</th><th>Situação</th><th>Último acesso</th><th>Ações</th></tr></thead><tbody>{users.map(u=><tr key={u.id}><td><b>{u.display_name}</b><small className="cell-detail">{u.email}</small></td><td>{label(u.role)}</td><td><span className={'status-tag '+(u.is_active?'ok':'blocked')}>{u.is_active?u.must_change_password?'Primeiro acesso':'Ativa':'Bloqueada'}</span></td><td>{date(u.last_login_at)}</td><td>{u.role==='admin'?<small>Protegida</small>:<><button title="Editar acesso" className="row-action" onClick={()=>start('edit',u)}><Pencil/></button><button title="Redefinir senha" className="row-action" onClick={()=>start('reset',u)}><KeyRound/></button></>}</td></tr>)}</tbody></table></div>{!users.length&&<p className="empty">Nenhuma conta encontrada.</p>}</article>
 <article className="v2-card"><h3>Histórico de administração</h3>{audit.map(a=><div className="recent" key={a.id}><b>{label(a.action)} · {a.target_name}</b><small>{date(a.created_at)}</small></div>)}{!audit.length&&<p className="empty">Ainda não há alterações de contas.</p>}</article>
 </Section>
}
const KINDS={relatorio:'Relatório gerencial',dossie:'Dossiê Resumo',apontamento:'Relatório de Apontamento Padrão',comparativo:'Quadro Comparativo'};
function defaultDoc(kind,client,ctx){
 const c=ctx?.client||client;
 const heading=c?'CLIENTE: '+c.name+'\nInstituição: '+(c.institution||'Não informada')+'\nStatus: '+label(c.status)+'\n':'';
 const tasks=ctx?.tasks||[],processes=ctx?.processes||[],activities=ctx?.activities||[];
 const lines=(arr,render)=>arr.length?arr.map(render).join('\n'):'Nenhum registro vinculado.';
 if(kind==='dossie')return heading+'\n1. RESUMO EXECUTIVO\n'+(c?.notes||'[Descreva a situação e os principais fatos.]')+'\n\n2. PROCESSOS VINCULADOS\n'+lines(processes,p=>'- '+(p.process_number||'Sem número')+' | '+(p.court||'Vara não informada')+' | '+label(p.status)+' | Prazo: '+date(p.next_deadline))+'\n\n3. HISTÓRICO DE ATENDIMENTO\n'+lines(activities,a=>'- '+date(a.contacted_at)+' | '+label(a.channel)+' | '+a.subject+(a.outcome?' — '+a.outcome:''))+'\n\n4. PENDÊNCIAS\n'+lines(tasks,t=>'- '+t.title+' | '+label(t.status)+' | '+date(t.due_date))+'\n\n5. ANÁLISE DE RISCO E RECOMENDAÇÃO\n[Preencha após revisão dos documentos e fatos.]\n\n6. PLANO DE AÇÃO\n[Responsável, prazo e próximo passo.]';
 if(kind==='apontamento')return heading+'\n1. OCORRÊNCIA / FATO\n[Descreva objetivamente.]\n\n2. EVIDÊNCIAS E FONTES\n[Documentos, protocolos e datas.]\n\n3. PONTOS DE ATENÇÃO\n[Não conformidades e riscos.]\n\n4. AÇÃO CORRETIVA\n[Responsável e prazo.]\n\n5. CONCLUSÃO\n[Resultado esperado e pendências.]';
 if(kind==='comparativo')return heading+'\nOBJETIVO DA COMPARAÇÃO\n[Descreva os cenários analisados.]\n\nCRITÉRIO | CENÁRIO A | CENÁRIO B\nValor | [valor] | [valor]\nPrazo | [prazo] | [prazo]\nRisco | [risco] | [risco]\nBenefício | [benefício] | [benefício]\n\nCONCLUSÃO E RECOMENDAÇÃO\n[Registre a escolha fundamentada e as ressalvas.]';
 return heading+'\n1. PERÍODO E OBJETIVO\n[Informe o período e o objetivo.]\n\n2. INDICADORES\n[Inclua números, fonte e critérios.]\n\n3. RESULTADOS E DESVIOS\n[Analise os resultados.]\n\n4. PENDÊNCIAS E RISCOS\n[Identifique pontos prioritários.]\n\n5. PLANO DE AÇÃO\n[Responsável, prazo e conclusão.]';
}
export function Documents({rows,refresh}){
 const [docs,D]=useState([]),[doc,S]=useState(null),[error,E]=useState(''),[message,M]=useState(''),[busy,B]=useState(false);
 const load=useCallback(async()=>{try{D(await workspace('documents-list'))}catch(e){E(e.message)}},[refresh]);
 useEffect(()=>{load()},[load]);
 function newDoc(){E('');M('');S({id:null,kind:'dossie',client_id:'',title:'Dossiê Resumo',body:''})}
 async function generate(){
  if(doc.body&&!window.confirm('Substituir o texto atual pelo modelo?'))return;
  B(true);E('');try{
   const ctx=doc.client_id?await workspace('client-context',{client_id:doc.client_id}):null;
   S(old=>({...old,body:defaultDoc(old.kind,rows.clients.find(c=>c.id===old.client_id),ctx),title:KINDS[old.kind]+(ctx?.client?' — '+ctx.client.name:'')}));
   M('Modelo preparado. Revise os campos e as informações antes de emitir.')
  }catch(e){E(e.message)}finally{B(false)}
 }
 async function save(e){e.preventDefault();B(true);E('');M('');try{const out=await workspace('document-save',doc,true);S(old=>({...old,id:out.id}));M('Documento salvo.');await load()}catch(e){E(e.message)}finally{B(false)}}
 async function remove(d){if(!window.confirm('Excluir este documento?'))return;try{await workspace('document-delete',{id:d.id},true);if(doc?.id===d.id)S(null);await load();M('Documento excluído.')}catch(e){E(e.message)}}
 return <Section title="Relatórios e dossiês" subtitle="Modelos institucionais editáveis com registro no CRM." action={<button onClick={newDoc}><Plus/> Novo documento</button>}>
 <Notice error={error} message={message}/>
 {doc&&<><form className="v2-card form-card" onSubmit={save}><div className="table-title"><h3>{doc.id?'Editar documento':'Criar documento'}</h3><button type="button" className="secondary" onClick={()=>S(null)}>Fechar</button></div>
 <div className="form-grid"><label>Tipo<select value={doc.kind} onChange={e=>S({...doc,kind:e.target.value})}>{Object.entries(KINDS).map(([k,n])=><option key={k} value={k}>{n}</option>)}</select></label><label>Cliente<select value={doc.client_id||''} onChange={e=>S({...doc,client_id:e.target.value})}><option value="">Sem vínculo</option>{rows.clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label></div>
 <button type="button" className="secondary" onClick={generate} disabled={busy}><FileText/> Preencher modelo com dados do CRM</button>
 <p className="hint">O dossiê usa até 100 registros recentes de cada categoria vinculada ao cliente. É necessário revisar e complementar os fatos.</p>
 <label>Título<input value={doc.title} maxLength={180} onChange={e=>S({...doc,title:e.target.value})} required/></label>
 <label>Conteúdo<textarea className="doc-editor" value={doc.body} maxLength={100000} onChange={e=>S({...doc,body:e.target.value})} placeholder="Gere um modelo ou escreva seu documento."/></label>
 <div className="actions"><button type="button" className="secondary" onClick={()=>downloadFile(doc.title+'\n\n'+doc.body,'text/plain;charset=utf-8','documento.txt')}><Download/> Texto</button><button type="button" className="secondary" onClick={()=>window.print()}><Printer/> Imprimir / PDF</button><button disabled={busy}>{busy?'Salvando...':'Salvar documento'}</button></div>
 </form><article className="print-document"><div className="print-brand">NUBESENIOR <span>CRM OPERACIONAL</span></div><h1>{doc.title}</h1><p className="print-meta">{KINDS[doc.kind]} · {date(today())}</p><pre>{doc.body}</pre><footer>Documento interno · NubeSenior</footer></article></>}
 <article className="table-card"><div className="table-title"><h3>Documentos salvos</h3><span>{docs.length} documentos</span></div><div className="overflow"><table><thead><tr><th>Título</th><th>Tipo</th><th>Cliente</th><th>Atualização</th><th>Ações</th></tr></thead><tbody>{docs.map(d=><tr key={d.id}><td><b>{d.title}</b></td><td>{KINDS[d.kind]}</td><td>{d.client_name||'—'}</td><td>{date(d.updated_at)}</td><td><button className="row-action" title="Editar documento" onClick={()=>S(d)}><Pencil/></button><button className="row-action danger" title="Excluir documento" onClick={()=>remove(d)}><Trash2/></button></td></tr>)}</tbody></table></div>{!docs.length&&<p className="empty">Crie seu primeiro relatório ou dossiê.</p>}</article>
 </Section>
}
export function Transfers({cfg,onImported}){
 const [entity,S]=useState('clients'),[format,F]=useState('xlsx'),[prepared,P]=useState(null),[error,E]=useState(''),[message,M]=useState(''),[busy,B]=useState(false),[incoming,IP]=useState(null);
 const fields=cfg[entity]?.fields||[],headers=fields.map(f=>f[0]);
 function change(v){S(v);P(null);IP(null);E('');M('')}
 async function exportData(template=false){
  B(true);E('');M('');try{
   let rows=[];if(!template){for(let offset=0;offset<=10000;offset+=500){const page=await workspace('export',{entity,offset:String(offset),limit:'500'});rows.push(...page);if(rows.length>10000)throw Error('Exportação acima de 10.000 registros. Use a administração para uma exportação maior.');if(page.length<500)break;}}
   const columns=template?headers:[...headers,'id','created_at','updated_at'];
   const normalized=rows.map(r=>Object.fromEntries(columns.map(k=>[k,r[k]??''])));
   const filename='nubes-'+entity+(template?'-modelo':'-'+today());
   if(format==='xlsx')await exportWorkbook(columns,normalized,filename);
   else if(format==='json')downloadFile(JSON.stringify(normalized,null,2),'application/json',filename+'.json');
   else downloadFile(csvString(normalized,columns),'text/csv;charset=utf-8',filename+'.csv');
   M(template?'Modelo baixado.':rows.length+' registros exportados.')
  }catch(e){E(e.message)}finally{B(false)}
 }
 async function readFile(e){const file=e.target.files?.[0];e.target.value='';if(!file)return;P(null);E('');M('');B(true);try{
  if(file.size>5*1024*1024)throw Error('Envie um arquivo de até 5 MB.');
  let arr;const name=file.name.toLowerCase();if(name.endsWith('.xlsx'))arr=await workbookRows(file);
  else if(name.endsWith('.json'))arr=JSON.parse(await file.text());
  else if(name.endsWith('.csv'))arr=parseCsv(await file.text());
  else throw Error('Formato aceito: XLSX, CSV ou JSON.');
  if(isIndicatorRows(arr)){IP({name:file.name,metrics:parseIndicators(arr),...dateRangeFromName(file.name)});S('indicators');return}
  P({name:file.name,rows:normalizeRows(arr,fields)})
 }catch(e){E(e.message)}finally{B(false)}}
 async function doImport(){if(!prepared||!window.confirm('Criar '+prepared.rows.length+' novos registros? Esta importação não atualiza registros existentes.'))return;B(true);E('');try{const r=await workspace('import',{entity,rows:prepared.rows},true);P(null);M(r.imported+' registros importados com sucesso.');onImported()}catch(e){E(e.message)}finally{B(false)}}
 return <Section title="Planilhas e transferência de dados" subtitle="Importe registros de uma planilha ou exporte os dados do seu espaço de trabalho.">
 <Notice error={error} message={message}/>
 <div className="v2-card form-card"><label>Área de dados<select value={entity} onChange={e=>change(e.target.value)} disabled={busy}><option value="indicators">Indicadores (KPIs)</option>{Object.entries(cfg).map(([k,v])=><option key={k} value={k}>{v.title}</option>)}</select></label>{entity==='indicators'?<IndicatorHistory canTransfer={true} incoming={incoming}/>:<><div className="v2-grid transfer-grid">
 <article><h3><Download/> Exportar</h3><label>Formato<select value={format} onChange={e=>F(e.target.value)}><option value="xlsx">Excel (.xlsx)</option><option value="csv">CSV (.csv)</option><option value="json">JSON (.json)</option></select></label><div className="actions"><button onClick={()=>exportData()} disabled={busy}><Download/> Exportar dados</button><button className="secondary" onClick={()=>exportData(true)} disabled={busy}><FileSpreadsheet/> Baixar modelo</button></div><p className="hint">Até 10.000 registros por exportação. Arquivos podem conter dados pessoais; guarde-os em local protegido.</p></article>
 <article><h3><Upload/> Importar</h3><p>Use o modelo da área escolhida, preserve os cabeçalhos e preencha os campos. Até 200 registros por arquivo.</p><label className="file-control">Selecionar arquivo<input type="file" accept=".xlsx,.csv,.json" disabled={busy} onChange={readFile}/></label><p className="hint">A importação cria novos registros; não substitui os existentes. Vínculos a clientes usam o ID de um cliente da sua conta.</p></article>
 </div><div className="column-reference"><b>Campos do modelo</b><div>{fields.map(([k,n,t,r])=><span key={k} title={n}>{k}{r===true?' *':''}</span>)}</div>{fields.some(f=>f[2]==='select')&&<details><summary>Valores válidos dos campos de seleção</summary>{fields.filter(f=>f[2]==='select').map(([k,n,t,r])=><p key={k}><b>{n}:</b> {r.join(', ')}</p>)}</details>}</div></>}</div>
 {prepared&&entity!=='indicators'&&<article className="v2-card"><h3>Prévia · {prepared.name}</h3><p>{prepared.rows.length} registros prontos para importar.</p><div className="overflow"><table><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{prepared.rows.slice(0,5).map((r,i)=><tr key={i}>{headers.map(h=><td key={h}>{r[h]||'—'}</td>)}</tr>)}</tbody></table></div><div className="actions"><button className="secondary" onClick={()=>P(null)}>Cancelar</button><button disabled={busy} onClick={doImport}><Upload/> Confirmar importação</button></div></article>}
 </Section>
}
