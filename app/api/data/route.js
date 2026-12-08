import {NextResponse} from 'next/server';
import {callRpc,currentUser,tokenFromRequest,originIsAllowed} from '../../../lib/rpc';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const ALLOWED=new Set(['clients','tasks','processes','activities','institutions']);
async function run(req,action,b={}){const token=tokenFromRequest(req),user=await currentUser(req);if(!token||!user)return{response:NextResponse.json({error:'Sessão expirada. Entre novamente.'},{status:401})};const entity=String(b.entity||req.nextUrl.searchParams.get('entity')||'');if(!ALLOWED.has(entity))return{response:NextResponse.json({error:'Área inválida.'},{status:400})};return{data:await callRpc('crm_records',{p_token:token,p_action:action,p_entity:entity,p_record_id:b.id||null,p_data:b.data||{}})}}
export async function GET(req){try{const r=await run(req,'list');return r.response||NextResponse.json(r.data,{headers:{'Cache-Control':'no-store'}})}catch(e){return NextResponse.json({error:e.message},{status:400})}}
export async function POST(req){if(!originIsAllowed(req))return NextResponse.json({error:'Origem não permitida.'},{status:403});try{const b=await req.json(),r=await run(req,b.action==='update'?'update':'create',b);return r.response||NextResponse.json(r.data)}catch(e){return NextResponse.json({error:e.message},{status:400})}}
export async function DELETE(req){if(!originIsAllowed(req))return NextResponse.json({error:'Origem não permitida.'},{status:403});try{const b=await req.json(),r=await run(req,'delete',b);return r.response||NextResponse.json({ok:true})}catch(e){return NextResponse.json({error:e.message},{status:400})}}
