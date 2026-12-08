import {NextResponse} from 'next/server';
import {callRpc,currentUser,tokenFromRequest,originIsAllowed} from '../../../lib/rpc';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const COOKIE='crm_session',AGE=60*60*8;
function cookie(res,token){res.cookies.set({name:COOKIE,value:token,httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:AGE});return res}
export async function GET(req){try{return NextResponse.json({user:await currentUser(req)||null},{headers:{'Cache-Control':'no-store'}})}catch{const r=NextResponse.json({user:null});r.cookies.delete(COOKIE);return r}}
export async function POST(req){
if(!originIsAllowed(req))return NextResponse.json({error:'Origem não permitida.'},{status:403});
try{const b=await req.json(),token=tokenFromRequest(req);
if(b.action==='login'){const x=await callRpc('crm_login',{p_email:String(b.email||'').trim(),p_password:String(b.password||'')});if(!x?.ok||!x.token||!x.user)return NextResponse.json({error:x?.error||'E-mail ou senha inválidos.'},{status:401});return cookie(NextResponse.json({ok:true,user:x.user}),x.token)}
if(b.action==='finish-setup'){if(!token)return NextResponse.json({error:'Sessão expirada.'},{status:401});const x=await callRpc('crm_finish_setup',{p_token:token,p_new_password:String(b.password||'')});if(!x?.ok)return NextResponse.json({error:x?.error||'Não foi possível alterar a senha.'},{status:400});return NextResponse.json({ok:true,user:x.user})}
if(b.action==='logout'){if(token)await callRpc('crm_logout',{p_token:token});const r=NextResponse.json({ok:true});r.cookies.set({name:COOKIE,value:'',path:'/',maxAge:0,httpOnly:true,sameSite:'lax'});return r}
return NextResponse.json({error:'Ação inválida.'},{status:400})
}catch(e){return NextResponse.json({error:e.message||'Falha de autenticação.'},{status:400})}
}