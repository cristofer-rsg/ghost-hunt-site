import { NextResponse } from 'next/server';
import { db, getSession, requireAdmin } from '../../../../../lib/server.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const json = (data, status = 200) => NextResponse.json(data, { status });
const err = (message, status = 400) => json({ error: message }, status);

export async function POST(request, { params }) {
  try {
    const user = await getSession();
    if (!user) return err('Faça login para continuar.', 401);

    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const supabase = db();

    if (body.action === 'close') {
      const admin = await requireAdmin();
      if (!admin) return err('Acesso administrativo necessário.', 403);
      const { data, error } = await supabase
        .from('war_callups')
        .update({ status: 'closed', closed_at: new Date().toISOString() })
        .eq('id', id)
        .eq('status', 'open')
        .select('id,status,closed_at')
        .maybeSingle();
      if (error) throw error;
      if (!data) return err('Convocação não encontrada ou já encerrada.', 404);
      return json({ ok: true, callup: data });
    }

    if (body.action === 'respond') {
      if (user.role !== 'player' || !user.player) return err('Somente jogadores com acesso podem responder.', 403);
      const response = String(body.response || '');
      if (!['yes', 'no', 'reserve'].includes(response)) return err('Resposta inválida.');

      const { data: callup, error: callupError } = await supabase
        .from('war_callups')
        .select('id,status,deadline_at')
        .eq('id', id)
        .maybeSingle();
      if (callupError) throw callupError;
      if (!callup) return err('Convocação não encontrada.', 404);

      const expired = callup.deadline_at && new Date(callup.deadline_at).getTime() <= Date.now();
      if (callup.status !== 'open' || expired) {
        if (callup.status === 'open' && expired) {
          await supabase.from('war_callups').update({ status: 'closed', closed_at: new Date().toISOString() }).eq('id', id);
        }
        return err('O prazo de resposta desta convocação terminou.', 409);
      }

      const { error } = await supabase
        .from('war_callup_responses')
        .upsert({
          callup_id: id,
          player_name: String(user.player).slice(0, 50),
          response,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'callup_id,player_name' });
      if (error) throw error;
      return json({ ok: true, response });
    }

    return err('Ação não reconhecida.', 400);
  } catch (error) {
    return err(error instanceof Error ? error.message : 'Não foi possível atualizar a convocação.', 500);
  }
}
