const SUPABASE_URL=(process.env.SUPABASE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL||'').replace(/\/$/,'');
const KEY=process.env.SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||'';
export async function callRpc(name,args){if(!SUPABASE_URL||!KEY)throw Error('Supabase não configurado no servidor.');const r=await fetch(SUPABASE_URL+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+KEY,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store'});const raw=await r.text();let d=null;try{d=raw?JSON.parse(raw):null}catch{}if(!r.ok)throw Error(d?.message||d?.details||'Falha ao consultar o banco.');return d}
export function tokenFromRequest(req){return req.cookies.get('crm_session')?.value||''}
export async function currentUser(req){const t=tokenFromRequest(req);return t?callRpc('crm_session',{p_token:t}):null}
// Production aliases are explicitly allowed because Vercel can forward an internal Host.
const PRODUCTION_ORIGINS=new Set([
  'https://crm-operacional-mvp.vercel.app',
  'https://nubeseniordrika.vercel.app'
]);
export function originIsAllowed(req){
  const origin=req.headers.get('origin');
  if(!origin)return false;
  try{
    const parsed=new URL(origin);
    if(origin!==parsed.origin)return false;
    if(PRODUCTION_ORIGINS.has(origin))return true;
    if(process.env.NODE_ENV!=='production'){
      const host=req.headers.get('host');
      return parsed.protocol==='http:' &&
        ['localhost','127.0.0.1','[::1]'].includes(parsed.hostname) &&
        parsed.host===host;
    }
    return false;
  }catch{return false}
}
