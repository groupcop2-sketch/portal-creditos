import React, { useState } from 'react';
import { api, type PortalCreditosResponse, type PropuestaCondiciones } from '../../api';

type Props = {
  creditos: PortalCreditosResponse['creditos'];
  token?: string | null;
  formatMoney: (val?: number | null) => string;
  onRespondida: () => void;
};

/** Proposals of new conditions waiting for the client; the server applies the answer. */
export const PropuestasPendientes: React.FC<Props> = ({ creditos, token, formatMoney, onRespondida }) => {
  const pendientes = creditos.filter((c) => c.propuesta);
  if (!pendientes.length) return null;
  return (
    <section className="propuesta-card-list" aria-label="Propuestas pendientes de tu respuesta">
      {pendientes.map((c) => <Propuesta key={c.propuesta!.id} creditoId={c.id} consecutivo={c.consecutivo} propuesta={c.propuesta!} token={token} formatMoney={formatMoney} onRespondida={onRespondida} />)}
    </section>
  );
};

const Propuesta: React.FC<{ creditoId: number; consecutivo: string; propuesta: PropuestaCondiciones; token?: string | null; formatMoney: Props['formatMoney']; onRespondida: () => void }> = ({ creditoId, consecutivo, propuesta: p, token, formatMoney, onRespondida }) => {
  const [confirmar, setConfirmar] = useState<'aceptar' | 'rechazar' | null>(null);
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [hecho, setHecho] = useState('');

  const responder = async (acepta: boolean) => {
    const t = token || localStorage.getItem('portal_client_token') || '';
    setEnviando(true); setError('');
    try {
      await api.responderPropuesta(t, creditoId, p.id, { acepta, comentario: comentario.trim() || null });
      setHecho(acepta ? 'Aceptaste las nuevas condiciones. Tu solicitud continúa en estudio.' : 'Rechazaste la propuesta. Un asesor revisará tu solicitud.');
      window.setTimeout(onRespondida, 1500);
    } catch (e) { setError(e instanceof Error ? e.message : 'No pudimos registrar tu respuesta. Intenta de nuevo.'); }
    finally { setEnviando(false); }
  };

  const filas: Array<[string, string, string]> = [
    ['Valor a recibir', formatMoney(p.montoAnterior), formatMoney(p.monto)],
    ['Plazo', `${p.plazoAnterior} meses`, `${p.plazo} meses`],
    ['Cuota mensual', p.cuotaAnterior != null ? formatMoney(p.cuotaAnterior) : '—', formatMoney(p.cuota)]
  ];

  return (
    <article className="dashboard-pipeline-card propuesta-card" aria-labelledby={`propuesta-${p.id}`}>
      <header>
        <span className="section-badge-pill">REQUIERE TU RESPUESTA</span>
        <h3 id={`propuesta-${p.id}`}>Nuevas condiciones para tu solicitud #{consecutivo}</h3>
        <p>Al estudiar tu solicitud te proponemos estas condiciones. Tu solicitud queda en espera hasta que respondas.</p>
      </header>
      <table className="propuesta-tabla">
        <thead><tr><th scope="col"><span className="sr-only">Concepto</span></th><th scope="col">Solicitado</th><th scope="col">Propuesta</th></tr></thead>
        <tbody>{filas.map(([k, a, n]) => <tr key={k}><th scope="row">{k}</th><td>{a}</td><td><strong>{n}</strong></td></tr>)}</tbody>
      </table>
      <p className="propuesta-total">Valor total del crédito (con fianza y cargos): <strong>{formatMoney(p.valorCredito)}</strong></p>
      {p.observacion && <p className="propuesta-nota"><strong>Mensaje del analista:</strong> {p.observacion}</p>}

      {hecho ? <p className="propuesta-ok" role="status">{hecho}</p> : confirmar ? (
        <div className="propuesta-confirmar">
          <label>
            <span>{confirmar === 'aceptar' ? 'Comentario (opcional)' : '¿Por qué la rechazas? (opcional)'}</span>
            <textarea rows={2} maxLength={1000} value={comentario} onChange={(e) => setComentario(e.target.value)} />
          </label>
          <div className="propuesta-acciones">
            <button type="button" className="portal-btn-secondary" disabled={enviando} onClick={() => setConfirmar(null)}>Volver</button>
            <button type="button" className={confirmar === 'aceptar' ? 'portal-btn-primary' : 'portal-btn-danger'} disabled={enviando} onClick={() => responder(confirmar === 'aceptar')}>
              {enviando ? 'Enviando…' : confirmar === 'aceptar' ? 'Confirmar: acepto las nuevas condiciones' : 'Confirmar rechazo'}
            </button>
          </div>
        </div>
      ) : (
        <div className="propuesta-acciones">
          <button type="button" className="portal-btn-secondary" disabled={!token} onClick={() => setConfirmar('rechazar')}>Rechazar</button>
          <button type="button" className="portal-btn-primary" disabled={!token} onClick={() => setConfirmar('aceptar')}>Aceptar condiciones</button>
        </div>
      )}
      {error && <p className="propuesta-error" role="alert">{error}</p>}
    </article>
  );
};
