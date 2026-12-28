import {NextResponse} from 'next/server';
import {callRpc,tokenFromRequest,originIsAllowed} from '../../../lib/rpc';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const GET_ACTIONS=new Set(['access','dashboard','users-list','audit-list','documents-list','client-context','export']);
const POST_ACTIONS=new Set(['user-create','user-update','user-reset','document-save','document-delete','import']);
function reply(data,status=200){return NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}})}
async function run(req,action,data){
 const token=tokenFromRequest(req);
 if(!token)return reply({error:'Sessão expirada. Entre novamente.'},401);
 try{return reply(await callRpc('crm_workspace',{p_token:token,p_action:action,p_data:data}))}
 catch(error){return reply({error:error.message||'Não foi possível concluir a operação.'},400)}
}
export async function GET(req){
 const action=req.nextUrl.searchParams.get('action');
 if(!GET_ACTIONS.has(action))return reply({error:'Ação inválida.'},400);
 const data=Object.fromEntries(req.nextUrl.searchParams);
 delete data.action; return run(req,action,data);
}
export async function POST(req){
 if(!originIsAllowed(req))return reply({error:'Origem não permitida.'},403);
 try{const body=await req.json();
 if(!POST_ACTIONS.has(body.action))return reply({error:'Ação inválida.'},400);
 return run(req,body.action,body.data||{})}
 catch{return reply({error:'Solicitação inválida.'},400)}
}
