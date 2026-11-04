import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import crypto from 'node:crypto';

export function db() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Configuração do Supabase ausente no servidor.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET precisa ter pelo menos 32 caracteres.');
  return new TextEncoder().encode(s);
};
export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.pbkdf2Sync(password, salt, 260000, 32, 'sha256').toString('hex');
  return `${salt}$${hash}`;
}
export function verifyPassword(password, stored) {
  try {
    const [salt, expected] = stored.split('$');
    const actual = Buffer.from(hashPassword(password, salt).split('$')[1], 'hex');
    const wanted = Buffer.from(expected, 'hex');
    return actual.length === wanted.length && crypto.timingSafeEqual(actual, wanted);
  } catch { return false; }
}
export async function setSession(user) {
  const token = await new SignJWT(user).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('30d').sign(secret());
  const jar = await cookies();
  jar.set('gh_session', token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 });
}
export async function getSession() {
  try {
    const jar = await cookies();
    const token = jar.get('gh_session')?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, secret());
    return payload;
  } catch { return null; }
}
export async function clearSession() {
  const jar = await cookies();
  jar.set('gh_session', '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 0 });
}
export async function requireAdmin() {
  const session = await getSession();
  if (!session || !['admin', 'operator'].includes(session.role)) return null;
  return session;
}
export function monthBounds(month) {
  const [y, m] = month.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1, 3)); // 00:00 em São Paulo
  const end = new Date(Date.UTC(y, m, 1, 3));
  return { start: start.toISOString(), end: end.toISOString() };
}
export function buildRanking(players, events) {
  const totals = new Map();
  for (const e of events) {
    if (!e.player) continue;
    const t = totals.get(e.player) || { wars: 0, league: 0, donations: 0, games: 0, penalties: 0 };
    const p = Number(e.points || 0);
    if (p < 0) t.penalties += Math.abs(p);
    else if (e.category === 'Guerras') t.wars += p;
    else if (e.category === 'Liga dos Clãs') t.league += p;
    else if (e.category === 'Doações') t.donations += p;
    else if (e.category === 'Jogos do Clã') t.games = Math.max(t.games, p);
    totals.set(e.player, t);
  }
  return players.map(p => {
    const t = totals.get(p.name) || {};
    const wars = Math.min(200, t.wars || 0), league = Math.min(20, t.league || 0);
    const donations = Math.min(15, t.donations || 0), games = Math.min(25, t.games || 0);
    const penalties = t.penalties || 0;
    const eligible = (p.eligible ?? 'Elegível') === 'Elegível' && (p.whatsapp ?? 'Sim') === 'Sim';
    return { player: p.name, eligible, wars, league, donations, games, penalties, total: eligible ? Math.max(0, wars + league + donations + games - penalties) : 0 };
  }).sort((a,b) => b.total-a.total || a.player.localeCompare(b.player, 'pt-BR')).map((p,i) => ({...p, position:i+1}));
}
