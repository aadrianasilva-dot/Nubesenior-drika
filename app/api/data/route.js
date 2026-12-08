import { NextResponse } from 'next/server';
import { callRpc, tokenFromRequest, currentUser, originIsAllowed } from '../../../lib/rpc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const ENTITIES = new Set(['clients', 'tasks', 'processes', 'activities', 'institutions']);

async function run(request, action, body = {}) {
  const token = tokenFromRequest(request);
  const user = await currentUser(request);
  if (!token || !user) return { response: NextResponse.json({ error: 'Sess√£o expirada. Entre novamente.' }, { status: 401 }) };

  const entity = String(body.entity || request.nextUrl.searchParams.get('entity') || '');
  if (!ENTITIES.has(entity)) return { response: NextResponse.json({ error: '√Årea inv√°lida.' }, { status: 400 }) };

  try {
    const data = await callRpc('crm_records', {
      p_token: token,
      p_action: action,
      p_entity: entity,
      p_record_id: body.id || null,
      p_data: body.data || {}
    });
    return { data };
  } catch (error) {
    return { response: NextResponse.json({ error: error.message || 'N√£o foi poss√≠vel acessar os registros.' }, { status: 400 }) };
  }
}

export async function GET(request) {
  const result = await run(request, 'list');
  return result.response || NextResponse.json(result.data, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  if (!originIsAllowed(request)) return NextResponse.json({ error: 'Origem n√£o permitida.' }, { status: 403 });
  ∂ªßq´^