const URL=(process.env.SUPABASE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL||'').replace(/\/$/,'');
const KEY=process.env.SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||'';
export async function callRpc(name,args){if(!URL||!KEY)throw Error('Supabase não configurado no servidor.');const r=await fetch(URL+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+KEY,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store'});const raw=await r.text();let d=null;try{d=raw?JSON.parse(raw):null}catch{}if(!r.ok)throw Error(d?.message||d?.details||'Falha ao consultar o banco.');return d}
export function tokenFromRequest(req){return req.cookies.get('crm_session')?.value||''}
export async function currentUser(req){const t=tokenFromRequest(req);return t?callRpc('crm_session',{p_token:t}):null}
export function originIsAllowed(req){const o=req.headers.get('origin'),h=req.headers.get('host');if(!o||!h)return true;try{return new URL(o).host===h}catch{return false}}
