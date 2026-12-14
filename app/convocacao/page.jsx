'use client';

import { useCallback, useEffect, useState } from 'react';
import './convocacao.css';

const responseLabels = { yes: 'Vai participar', no: 'Não vai participar', reserve: 'Reserva' };
const responseOptions = [
  { value: 'yes', label: 'Sim, vou participar' },
  { value: 'no', label: 'Não vou participar' },
  { value: 'reserve', label: 'Quero ficar como reserva' },
];

async function api(path, body) {
  const response = await fetch('/api/war-callups' + path, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Não foi possível concluir a operação.');
  return data;
}

function dateLabel(value) {
  if (!value) return 'Sem prazo definido';
  return new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

export default function ConvocacaoPage() {
  const [user, setUser] = useState(null);
  const [callups, setCallups] = useState([]);
  const [title, setTitle] = useState('Inscrição para próxima guerra');
  const [deadline, setDeadline] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const data = await api('');
    setCallups(data.callups || []);
    setUser(data.user);
  }, []);

  useEffect(() => {
    refresh().catch((error) => setNotice(error.message)).finally(() => setLoading(false));
  }, [refresh]);

  async function createCallup(event) {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    try {
      await api('', { title, deadlineAt: deadline ? new Date(deadline).toISOString() : null });
      setTitle('Inscrição para próxima guerra');
      setDeadline('');
      setNotice('Convocação aberta com sucesso.');
      await refresh();
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function respond(id, response) {
    setBusy(true);
    setNotice('');
    try {
      await api('/' + id, { action: 'respond', response });
      setNotice('Sua resposta foi registrada. Você pode alterá-la enquanto a convocação estiver aberta.');
      await refresh();
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function closeCallup(id) {
    if (!window.confirm('Deseja encerrar esta convocação? Os jogadores não poderão mais alterar as respostas.')) return;
    setBusy(true);
    setNotice('');
    try {
      await api('/' + id, { action: 'close' });
      setNotice('Convocação encerrada.');
      await refresh();
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  const isAdmin = user && ['admin', 'operator'].includes(user.role);

  return (
    <main className="callup-page">
      <header className="callup-header">
        <a className="callup-brand" href="/">← GHOST HUNT</a>
        <span>GESTÃO DE GUERRAS</span>
      </header>

      <section className="callup-main">
        <div className="callup-intro">
          <div className="callup-eyebrow">ORGANIZAÇÃO DO CLÃ</div>
          <h1>CONVOCAÇÃO <em>DE GUERRA</em></h1>
          <p>Confirme sua disponibilidade para a próxima guerra. A liderança acompanha as respostas em tempo real.</p>
        </div>

        {notice && <div className="callup-notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Fechar aviso">×</button></div>}

        {loading && <div className="callup-empty">Carregando convocações...</div>}

        {!loading && !user && (
          <div className="callup-empty">
            <h2>ACESSO RESTRITO</h2>
            <p>Entre com seu acesso de jogador ou liderança para consultar e responder à convocação.</p>
            <a className="callup-primary" href="/">Ir para o login</a>
          </div>
        )}

        {isAdmin && (
          <section className="callup-create">
            <div className="callup-eyebrow">PAINEL DA LIDERANÇA</div>
            <h2>ABRIR NOVA CONVOCAÇÃO</h2>
            <form onSubmit={createCallup}>
              <label>
                Título
                <input value={title} onChange={(event) => setTitle(event.target.value)} minLength={3} maxLength={100} required />
              </label>
              <label>
                Prazo para resposta
                <input type="datetime-local" value={deadline} onChange={(event) => setDeadline(event.target.value)} />
              </label>
              <p className="callup-hint">Ao atingir o prazo, a convocação será encerrada automaticamente na próxima consulta.</p>
              <button className="callup-primary" disabled={busy}>{busy ? 'Aguarde...' : 'Abrir convocação'}</button>
            </form>
          </section>
        )}

        {!loading && user && (
          <section className="callup-list">
            <div className="callup-list-heading">
              <div><div className="callup-eyebrow">DISPONIBILIDADE DOS JOGADORES</div><h2>CONVOCAÇÕES</h2></div>
              <span>{callups.length} registro(s)</span>
            </div>
            {callups.length === 0 && <div className="callup-empty">Ainda não existe uma convocação aberta pela liderança.</div>}
            {callups.map((callup) => (
              <article className="callup-card" key={callup.id}>
                <div className="callup-card-top">
                  <div><span className={'callup-status ' + callup.status}>{callup.status === 'open' ? 'ABERTA' : 'ENCERRADA'}</span><h3>{callup.title}</h3></div>
                  <span className="callup-date">{dateLabel(callup.deadline_at)}</span>
                </div>
                <div className="callup-counts">
                  <div><strong>{callup.counts.yes}</strong><span>Confirmados</span></div>
                  <div><strong>{callup.counts.no}</strong><span>Não participarão</span></div>
                  <div><strong>{callup.counts.reserve}</strong><span>Reservas</span></div>
                  <div><strong>{Math.max(0, (user.role === 'player' ? 0 : 0))}</strong><span>&nbsp;</span></div>
                </div>

                {user.role === 'player' && (
                  <div className="callup-response-area">
                    <p>{callup.myResponse ? 'Sua resposta atual: ' + responseLabels[callup.myResponse] : 'Informe sua disponibilidade:'}</p>
                    <div className="callup-response-actions">
                      {responseOptions.map((option) => (
                        <button
                          key={option.value}
                          className={'callup-choice ' + (callup.myResponse === option.value ? 'selected' : '')}
                          disabled={busy || callup.status !== 'open'}
                          onClick={() => respond(callup.id, option.value)}
                        >{option.label}</button>
                      ))}
                    </div>
                  </div>
                )}

                {isAdmin && (
                  <div className="callup-admin-details">
                    <div className="callup-response-list">
                      {(callup.responses || []).map((item) => (
                        <div className="callup-response-row" key={item.id}>
                          <span>{item.player_name}</span><strong className={'response-' + item.response}>{responseLabels[item.response]}</strong>
                        </div>
                      ))}
                      {callup.responses?.length === 0 && <p className="callup-hint">Nenhum jogador respondeu ainda.</p>}
                    </div>
                    {callup.status === 'open' && <button className="callup-close" disabled={busy} onClick={() => closeCallup(callup.id)}>Encerrar convocação</button>}
                  </div>
                )}
                <div className="callup-card-foot">Criada por {callup.created_by} • {dateLabel(callup.created_at)}</div>
              </article>
            ))}
          </section>
        )}
      </section>
    </main>
  );
}
