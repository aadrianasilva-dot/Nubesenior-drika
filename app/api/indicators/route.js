import {NextResponse} from 'next/server';
import {callRpc,tokenFromRequest,originIsAllowed} from '../../../lib/rpc';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const reply=(data,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}});
async function execute(req,action,data={}){
 const token=tokenFromRequest(req);
 if(!token)return reply({error:'Sessão expirada. Entre novamente.'},401);
 try{return reply(await callRpc('crm_kpi_history',{p_token:token,p_action:action,p_data:data}))}
 catch(e){return reply({error:e.message||'Não foi possível concluir a operação.'},400)}
}
export async function GET(req){return execute(req,'list')}
export async function POST(req){
 if(!originIsAllowed(req))return reply({error:'Origem não permitida.'},403);
 try{const body=await req.json();if(body.action!=='import')return reply({error:'Ação inválida.'},400);return execute(req,'import',body.data||{})}
 catch{return reply({error:'Solicitação inválida.'},400)}
}
