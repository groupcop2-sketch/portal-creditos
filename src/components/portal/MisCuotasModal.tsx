import React, { useEffect, useState } from 'react';
import { api, type PortalCuotasResponse } from '../../api';

type Props = {
  token: string;
  creditoId: number;
  consecutivo: string;
  formatMoney: (val?: number | null) => string;
  onClose: () => void;
};

const ESTADO_TEXTO: Record<string, string> = {
  PAGADA: 'Pagada',
  PENDIENTE: 'Por pagar',
  ABONO_PARCIAL: 'Pago parcial',
  VENCIDA: 'Vencida',
  EN_MORA: 'En mora'
};

const fecha = (v: string) => v.split('-').reverse().join('/');

export const MisCuotasModal: React.FC<Props> = ({ token, creditoId, consecutivo, formatMoney, onClose }) => {
  const [data, setData] = useState<PortalCuotasResponse | null>(null);
  const [error, setError] = useState('');
  const [descargando, setDescargando] = useState(false);

  useEffect(() => {
    api.listCuotasCredito(token, creditoId)
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'No se pudieron cargar tus cuotas'));
  }, [token, creditoId]);

  const descargar = async () => {
    setDescargando(true);
    setError('');
    try {
      const url = URL.createObjectURL(await api.descargarPlanPagos(token, creditoId));
      const a = document.createElement('a');
      a.href = url;
      a.download = `plan-de-pagos-${consecutivo}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo descargar el plan de pagos');
    } finally {
      setDescargando(false);
    }
  };

  const r = data?.resumen;
  return (
    <div className="onboarding-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="mis-cuotas-title">
      <div className="onboarding-modal-card doc-modal-card mis-docs mis-cuotas animate-fadeIn">
        <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Cerrar">✕</button>
        <h2 id="mis-cuotas-title">Cuotas del crédito #{consecutivo}</h2>

        {!data && !error && <p className="mis-docs-intro">Cargando…</p>}

        {r && (
          <dl className="mis-cuotas-resumen">
            <div>
              <dt>Próxima cuota</dt>
              <dd>{r.proxima ? formatMoney(r.proxima.saldo) : '—'}</dd>
              {r.proxima && <small>Vence el {fecha(r.proxima.vence)}</small>}
            </div>
            <div className={r.cuotasVencidas ? 'is-vencido' : ''}>
              <dt>Vencido</dt>
              <dd>{formatMoney(r.valorVencido)}</dd>
              <small>{r.cuotasVencidas ? `${r.cuotasVencidas} cuota(s) sin pagar` : 'Estás al día'}</small>
            </div>
            <div>
              <dt>Total por pagar</dt>
              <dd>{formatMoney(r.totalPorPagar)}</dd>
              <small>{r.cuotasPendientes} cuota(s) pendientes</small>
            </div>
          </dl>
        )}

        {data && data.cuotas.length === 0 && <p className="mis-docs-intro">Tu plan de pagos se genera cuando el crédito se desembolsa.</p>}

        {data && data.cuotas.length > 0 && (
          <div className="mis-cuotas-tabla">
            <table className="portal-data-table">
              <thead>
                <tr><th>Cuota</th><th>Vence</th><th>Valor</th><th>Mora</th><th>Pagado</th><th>Por pagar</th><th>Estado</th></tr>
              </thead>
              <tbody>
                {data.cuotas.map((q) => (
                  <tr key={q.numero} className={`cuota-${q.estado.toLowerCase()}`}>
                    <td>{q.numero}</td>
                    <td>{fecha(q.vence)}</td>
                    <td>{formatMoney(q.valorCuota)}</td>
                    <td>{q.mora ? formatMoney(q.mora) : '—'}</td>
                    <td>{q.pagado ? formatMoney(q.pagado) : '—'}</td>
                    <td><strong>{formatMoney(q.saldo)}</strong></td>
                    <td><span className="cuota-estado">{ESTADO_TEXTO[q.estado] ?? q.estado}{q.diasMora > 0 ? ` · ${q.diasMora} días` : ''}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.cuotas.length > 0 && (
          <button type="button" className="mis-docs-btn mis-cuotas-pdf" onClick={() => void descargar()} disabled={descargando}>
            {descargando ? 'Descargando…' : 'Descargar plan de pagos (PDF)'}
          </button>
        )}
        {error && <p className="mis-docs-error" role="alert">{error}</p>}
      </div>
    </div>
  );
};
