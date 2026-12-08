const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';

export async function callRpc(functionName, args) {
  if (!SUPABASE_URL || !SUPABASE_KEY) throw new Error('O servidor ainda nÃ£o foi conectado ao Supabase.');
  const response = await fetch(SUPABASE_URL + '/rest/v1/rpc/' + functionName, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: 'Bearer ' + SUPABASE_KEY,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(args),
    cache: 'no-store'
  });
  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : null; }
  catch { data = null; }
  if (!response.ok) {
    const message = data?.message || data?.details || 'Falha ao consultar o banco de dados.';
    throw new Error(message);
  }
  return data;
}

export function tokenFromRequest(request) {
  return request.cookies.get('crm_session')?.value || '';
}

export async function currentUser(request) {
  const token = tokenFromRequest(request);
  if (!token) return null;
  return callRpc('crm_session', { p_token: token });
}

export function originIsAllowed(request) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || !host) return true;
  try { return new URL(origin).host === host; }
  catch { return false; }
¶»§q«^