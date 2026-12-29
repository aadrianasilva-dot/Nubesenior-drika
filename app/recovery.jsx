'use client';
import {useEffect,useState} from 'react';
import {KeyRound,Copy,ShieldCheck} from 'lucide-react';
async function request(action,data={}){
 const r=await fetch('/api/auth',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...data})});
 const x=await r.json().catch(()=>({}));
 if(!r.ok)throw Error(x.error||'Não foi possível concluir.');
 return x;
}
const valid=p=>p.length>=12&&new TextEncoder().encode(p).length<=72&&/[A-Za-z]/.test(p)&&/[0-9]/.test(p);
export function RecoveryLogin({email,onBack,onSuccess}){
 const [address,E]=useState(email),[code,C]=useState(''),[password,P]=useState(''),[confirm,CF]=useState(''),[error,ER]=useState(''),[busy,B]=useState(false);
 async function save(e){
  e.preventDefault();ER('');
  if(!valid(password)){ER('Use pelo menos 12 caracteres (até 72 bytes), com letras e números.');return;}
  if(password!==confirm){ER('As senhas não conferem.');return;}
  B(true);
  try{await request('recovery-reset',{email:address,code:code.trim(),password});P('');CF('');C('');onSuccess(address)}
  catch(e){ER(e.message)}finally{B(false)}
 }
 return <form className="auth-form" onSubmit={save}><small>RECUPERAÇÃO DE ACESSO</small><h2>Redefina sua senha</h2><p className="recovery-note">Utilize o código de recuperação gerado anteriormente em Segurança da conta. Ele só funciona uma vez.</p><label>E-mail<input type="email" value={address} onChange={e=>E(e.target.value)} required autoComplete="username"/></label><label>Código de recuperação<input type="password" value={code} onChange={e=>C(e.target.value)} required autoComplete="off" spellCheck={false}/></label><label>Nova senha<input type="password" value={password} onChange={e=>P(e.target.value)} required minLength={12} autoComplete="new-password"/></label><label>Confirmar senha<input type="password" value={confirm} onChange={e=>CF(e.target.value)} required minLength={12} autoComplete="new-password"/></label>{error&&<p role="alert" className="error">{error}</p>}<button disabled={busy}>{busy?'Redefinindo...':'Redefinir senha'}</button><button type="button" className="secondary" disabled={busy} onClick={onBack}>Voltar ao acesso</button><p className="hint">Sem código? Solicite uma nova senha temporária à administração.</p></form>
}
export function AccountSecurity(){
 const [configured,S]=useState(null),[password,P]=useState(''),[code,C]=useState(''),[error,ER]=useState(''),[message,M]=useState(''),[busy,B]=useState(false);
 useEffect(()=>{let live=true;request('recovery-status').then(x=>{if(live)S(x.configured)}).catch(e=>{if(live)ER(e.message)});return()=>{live=false}},[]);
 async function action(e,kind){
  e.preventDefault();if(!password){ER('Informe a senha atual.');return;}ER('');M('');
  if(kind==='disable'&&!window.confirm('Desativar o código de recuperação atual?'))return;
  if(kind==='generate'&&configured&&!window.confirm('Gerar outro código? O anterior deixará de funcionar.'))return;
  B(true);
  try{const x=await request('recovery-'+kind,{password});S(x.configured);C(x.code||'');P('');M(kind==='disable'?'Recuperação desativada.':'Código gerado. Guarde-o em local seguro.')}
  catch(e){ER(e.message)}finally{B(false)}
 }
 async function copy(){try{await navigator.clipboard.writeText(code);M('Código copiado. Guarde-o em um local seguro.')}catch{M('Selecione e copie o código manualmente.')}}
 return <section className="v2-section"><div className="heading"><div><h1><ShieldCheck/> Segurança da conta</h1><p>Recupere o acesso de forma independente.</p></div></div><article className="v2-card form-card recovery-card"><h3><KeyRound/> Código de recuperação</h3><p>Se esquecer a senha, use este código na opção “Esqueci minha senha” da tela inicial. O código é individual, de uso único, e não é enviado por e-mail. Guarde-o em um gerenciador de senhas ou em local privado e separado da senha.</p>{configured!==null&&<p><span className={'status-tag '+(configured?'ok':'blocked')}>{configured?'Código ativo':'Nenhum código configurado'}</span></p>}<form className="recovery-controls" onSubmit={e=>action(e,'generate')}><label>Confirme sua senha atual<input type="password" required value={password} onChange={e=>P(e.target.value)} autoComplete="current-password"/></label><div className="actions"><button disabled={busy||configured===null}>{configured?'Gerar novo código':'Gerar código de recuperação'}</button>{configured&&<button type="button" className="secondary" disabled={busy} onClick={e=>action(e,'disable')}>Desativar código</button>}</div></form>{error&&<p role="alert" className="error">{error}</p>}{message&&<p role="status" className="success-note">{message}</p>}{code&&<div className="recovery-secret"><strong>Guarde agora: exibido somente nesta tela.</strong><code>{code}</code><div className="actions"><button type="button" onClick={copy}><Copy/> Copiar código</button><button type="button" className="secondary" onClick={()=>{C('');M('Código ocultado.')}}>Ocultar</button></div></div>}<p>Depois de usar o código ou após alterar a senha, gere um novo. Não compartilhe o código com ninguém.</p></article></section>
}
