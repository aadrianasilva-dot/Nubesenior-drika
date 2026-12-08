import { NextResponse } from 'next/server';
import { callRpc, tokenFromRequest, currentUser, originIsAllowed } from '../../../lib/rpc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const COOKIE = 'crm_session';
const COOKIE_MAX_AGE = 60 * 60 * 8;

function setSessionCookie(response, token) {
  response.cookies.set({
    name: COOKIE,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: COOKIE_MAX_AGE
  });
  return response;
}

export async function GET(request) {
  try {
    const user = await currentUser(request);
    return NextResponse.json({ user: user || null }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    const response = NextResponse.json({ user: null }, { headers: { 'Cache-Control': 'no-store' } });
    response.cookies.delete(COOKIE);
    return response;
  }
}

export async function POST(request) {
  if (!originIsAllowed(request)) return NextResponse.json({ error: 'Origem nÃ£o permitida.' }, { status: 403 });
  try {
    const body = await request.json();
    const action = String(body.action || '');
    const existingToken = tokenFromRequest(request);

    if (action === 'logout') {
      if (existingToken) await callRpc('crm_logout', { p_token: existingToken });
      const response = NextResponse.json({ ok: true });
      response.cookies.set({ name: COOKIE, value: '', path: '/', maxAge: 0, httpOnly: true, sameSite: 'lax' });
      r¶»§q«^