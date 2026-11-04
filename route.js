import { NextResponse } from 'next/server';
import { db, hashPassword, verifyPassword, setSession, getSession, clearSession, requireAdmin, monthBounds, buildRanking } from '../../../lib/server.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (data, status=200) => NextResponse.json(data, { status });
const err = (message, status=400) => json({ error: message }, status);
const currentMonth = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(new Date());

export async function GET(req, { params }) {
  try {
    const path = (await params).path || [];
    const route = path.join('/');
    const supabase = db();
    if (route === 'me') return json({ user: await getSession() });
    if (route === 'public') {
      const month = new URL(req.url).searchParams.get('month') || currentMonth();
      const { start, end } = monthBounds(month);
      const [playersRes, eventsRes, archivesRes] = await Promise.all([
        supabase.from('players').select('name,eligible,whatsapp').order('name'),
        supabase.from('events').select('id,player,category,activity,points,created_at').gte('created_at', start).lt('created_at', end).order('created_at', {ascending:false}).limit(5000),
        supabase.from('monthly_rankings').select('month_key').order('month_key', {ascending:false}).limit(500)
      ]);
      if (playersRes.error) throw playersRes.error;
      if (eventsRes.error) throw eventsRes.error;
      const players = playersRes.data || [], events = eventsRes.data || [];
      return json({ month, playersCount: players.length, ranking: buildRanking(players, events), events: events.slice(0, 20), months: [...new Set([month, ...(archivesRes.data || []).map(x=>x.month_key)])].sort().reverse() });
    }
    if (route === 'history') {
      const user = await getSession(); if (!user) return err('Faça login para consultar seu histórico.', 401);
      const name = user.role === 'player' ? user.player : new URL(req.url).searchParams.get('player');
      if (user.role === 'player' && new URL(req.url).searchParams.has('player')) return err('Acesso não permitido.', 403);
      let q = supabase.from('events').select('id,player,category,activity,points,created_at').eq('player', name).order('created_at',{ascending:false}).limit(500);
      const { data, error } = await q; if (error) throw error;
      return json({ events: data || [] });
    }
    return err('Rota não encontrada.', 404);
  } catch (e) { return err(e.message || 'Erro interno.', 500); }
}

export async function POST(req, { params }) {
  try {
    const path = (await params).path || [];
    const route = path.join('/');
    const body = await req.json().catch(()=>({}));
    const supabase = db();
    if (route === 'login') {
      const username = String(body.username || '').trim(); const password = String(body.password || '');
      if (!password) return err('Informe a senha.');
      if (!username && process.env.ADMIN_PASSWORD && password === process.env.ADMIN_PASSWORD) {
        await setSession({ role:'admin', label:'Administrador principal' }); return json({ ok:true });
      }
      if (username.toLowerCase() === 'operador' && process.env.OPERATOR_PASSWORD && password === process.env.OPERATOR_PASSWORD) {
        await setSession({ role:'operator', label:'Operador' }); return json({ ok:true });
      }
      const { data, error } = await supabase.from('player_accounts').select('player_name,password_hash').ilike('player_name', username).limit(1);
      if (error) throw error;
      const account = data?.[0];
      if (!account || !verifyPassword(password, account.password_hash)) return err('Usuário ou senha incorretos.', 401);
      await setSession({ role:'player', player:account.player_name, label:account.player_name }); return json({ ok:true });
    }
    if (route === 'register') {
      const name = String(body.username || '').trim(), password = String(body.password || '');
      if (name.length < 3 || name.length > 30 || /[%_]/.test(name)) return err('Use um nome entre 3 e 30 caracteres, sem % ou _.');
      if (password.length < 8) return err('A senha precisa ter pelo menos 8 caracteres.');
      const { data: existing, error: findError } = await supabase.from('player_accounts').select('id').ilike('player_name', name).limit(1);
      if (findError) throw findError;
      if (existing?.length) return err('Esse nome de usuário já está em uso.');
      const { error } = await supabase.from('player_accounts').insert({ player_name:name, password_hash:hashPassword(password), status:'approved' });
      if (error) throw error;
      await setSession({ role:'player', player:name, label:name }); return json({ ok:true });
    }
    if (route === 'logout') { await clearSession(); return json({ ok:true }); }
    const admin = await requireAdmin(); if (!admin) return err('Acesso administrativo necessário.', 403);
    if (route === 'event') {
      if (body.action === 'delete') {
        const { error } = await supabase.from('events').delete().eq('id', body.id); if (error) throw error;
      } else if (body.action === 'update') {
        const { error } = await supabase.from('events').update({ player:body.player, category:body.category, activity:body.activity, points:Number(body.points) }).eq('id',body.id); if (error) throw error;
      } else {
        const { error } = await supabase.from('events').insert({ player:body.player, category:body.category, activity:body.activity, points:Number(body.points) }); if (error) throw error;
      }
      return json({ok:true});
    }
    if (route === 'player') {
      if (body.action === 'delete') { const {error}=await supabase.from('players').delete().eq('name',body.name); if(error) throw error; }
      else if (body.action === 'update') { const {error}=await supabase.from('players').update({eligible:body.eligible,whatsapp:body.whatsapp}).eq('name',body.name); if(error) throw error; }
      else { const {error}=await supabase.from('players').insert({name:String(body.name||'').trim(),eligible:'Elegível',whatsapp:'Sim'}); if(error) throw error; }
      return json({ok:true});
    }
    return err('Rota não encontrada.',404);
  } catch (e) { return err(e.message || 'Erro interno.',500); }
}
