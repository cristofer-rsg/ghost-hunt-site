import { NextResponse } from 'next/server';
import { db, getSession, requireAdmin } from '../../../lib/server.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const json = (data, status = 200) => NextResponse.json(data, { status });
const err = (message, status = 400) => json({ error: message }, status);

export async function GET() {
  try {
    const user = await getSession();
    if (!user) return err('Faça login para acessar as convocações.', 401);

    const supabase = db();
    const now = new Date().toISOString();
    await supabase
      .from('war_callups')
      .update({ status: 'closed', closed_at: now })
      .eq('status', 'open')
      .not('deadline_at', 'is', null)
      .lte('deadline_at', now);

    const { data: callups, error: callupsError } = await supabase
      .from('war_callups')
      .select('id,title,war_type,status,deadline_at,created_by,created_at,closed_at')
      .order('created_at', { ascending: false })
      .limit(30);
    if (callupsError) throw callupsError;

    const ids = (callups || []).map((item) => item.id);
    const { data: responses, error: responsesError } = ids.length
      ? await supabase
          .from('war_callup_responses')
          .select('id,callup_id,player_name,response,updated_at')
          .in('callup_id', ids)
          .order('player_name')
      : { data: [], error: null };
    if (responsesError) throw responsesError;

    const isAdmin = ['admin', 'operator'].includes(user.role);
    let clanPlayerCount = 0;
    if (isAdmin) {
      const { count, error } = await supabase.from('players').select('name', { count: 'exact', head: true });
      if (error) throw error;
      clanPlayerCount = count || 0;
    }
    const items = (callups || []).map((callup) => {
      const current = (responses || []).filter((item) => item.callup_id === callup.id);
      return {
        ...callup,
        counts: {
          yes: current.filter((item) => item.response === 'yes').length,
          no: current.filter((item) => item.response === 'no').length,
          reserve: current.filter((item) => item.response === 'reserve').length,
          total: current.length,
          notResponded: isAdmin ? Math.max(0, clanPlayerCount - current.length) : undefined,
        },
        myResponse: user.role === 'player'
          ? current.find((item) => item.player_name === user.player)?.response || null
          : null,
        responses: isAdmin ? current : undefined,
      };
    });

    return json({ callups: items, user: { role: user.role, player: user.player || null } });
  } catch (error) {
    return err(error instanceof Error ? error.message : 'Erro ao carregar convocações.', 500);
  }
}

export async function POST(request) {
  try {
    const admin = await requireAdmin();
    if (!admin) return err('Acesso administrativo necessário.', 403);

    const body = await request.json().catch(() => ({}));
    const title = String(body.title || 'Inscrição para próxima guerra').trim();
    if (title.length < 3 || title.length > 100) return err('O título deve ter entre 3 e 100 caracteres.');

    let deadlineAt = null;
    if (body.deadlineAt) {
      const parsed = new Date(body.deadlineAt);
      if (Number.isNaN(parsed.getTime())) return err('Informe um prazo válido.');
      if (parsed.getTime() <= Date.now()) return err('O prazo precisa ser no futuro.');
      deadlineAt = parsed.toISOString();
    }

    const { data, error } = await db()
      .from('war_callups')
      .insert({
        title,
        war_type: 'normal',
        status: 'open',
        deadline_at: deadlineAt,
        created_by: String(admin.label || 'Liderança').slice(0, 80),
      })
      .select('id,title,war_type,status,deadline_at,created_by,created_at,closed_at')
      .single();
    if (error) throw error;
    return json({ callup: data }, 201);
  } catch (error) {
    return err(error instanceof Error ? error.message : 'Não foi possível abrir a convocação.', 500);
  }
}
