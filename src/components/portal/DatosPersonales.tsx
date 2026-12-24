import React, { useEffect, useState } from 'react';
import { api, type AutorizacionDatos, type PoliticaDatos, type SolicitudDatos, type TipoSolicitudDatos } from '../../api';

/** Links to "#politica-datos" open the policy anywhere in the portal; the same URL is the public policy address. */
export const ENLACE_POLITICA = '#politica-datos';

export const PoliticaDatosModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [politica, setPolitica] = useState<PoliticaDatos | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.politicaDatos().then(setPolitica).catch(() => setError('No se pudo cargar la política. Intenta de nuevo.'));
  }, []);
  return (
    <div className="onboarding-modal-overlay politica-overlay" role="dialog" aria-modal="true" aria-labelledby="politica-title">
      <div className="onboarding-modal-card doc-modal-card mis-docs politica-datos animate-fadeIn">
        <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Cerrar">✕</button>
        <h2 id="politica-title">{politica?.titulo ?? 'Política de Tratamiento de Datos Personales'}</h2>
        {!politica && !error && <p className="mis-docs-intro">Cargando…</p>}
        {error && <p className="mis-docs-error" role="alert">{error}</p>}
        {politica && (
          <>
            <p className="mis-docs-intro">Versión {politica.version}</p>
            {politica.secciones.map((s) => (
              <section key={s.titulo}>
                <h3>{s.titulo}</h3>
                {s.parrafos.map((p) => <p key={p.slice(0, 40)}>{p}</p>)}
              </section>
            ))}
          </>
        )}
      </div>
    </div>
  );
};

/** Blocks the portal until the client accepts the current policy version (new clients, old clients, or after a policy change). */
export const AutorizacionDatosModal: React.FC<{ token: string; autorizacion: AutorizacionDatos; onAceptada: () => void; onSalir: () => void }> = ({ token, autorizacion, onAceptada, onSalir }) => {
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const aceptar = async () => {
    setGuardando(true);
    setError('');
    try {
      await api.aceptarAutorizacionDatos(token);
      onAceptada();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar tu autorización');
    } finally {
      setGuardando(false);
    }
  };
  return (
    <div className="onboarding-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="autorizacion-title">
      <div className="onboarding-modal-card doc-modal-card mis-docs animate-fadeIn">
        <h2 id="autorizacion-title">Autorización para tratar tus datos</h2>
        <p className="mis-docs-intro">Para seguir usando el portal necesitamos tu autorización. Lee la <a href={ENLACE_POLITICA}>política de tratamiento de datos</a>.</p>
        <p className="autorizacion-texto">{autorizacion.texto}</p>
        {error && <p className="mis-docs-error" role="alert">{error}</p>}
        <div className="autorizacion-acciones">
          <button type="button" className="mis-docs-btn" onClick={onSalir} disabled={guardando}>No acepto, cerrar sesión</button>
          <button type="button" className="portal-btn-primary" onClick={() => void aceptar()} disabled={guardando}>{guardando ? 'Guardando…' : 'Acepto'}</button>
        </div>
      </div>
    </div>
  );
};

const TIPOS: Array<{ tipo: TipoSolicitudDatos; texto: string }> = [
  { tipo: 'CONSULTA', texto: 'Consultar qué datos míos tienen' },
  { tipo: 'ACTUALIZACION', texto: 'Actualizar mis datos' },
  { tipo: 'RECTIFICACION', texto: 'Corregir un dato equivocado' },
  { tipo: 'SUPRESION', texto: 'Eliminar mis datos' },
  { tipo: 'REVOCATORIA', texto: 'Revocar mi autorización' }
];
const fecha = (v: string) => v.slice(0, 10).split('-').reverse().join('/');

export const MisDatosModal: React.FC<{ token: string; onClose: () => void }> = ({ token, onClose }) => {
  const [solicitudes, setSolicitudes] = useState<SolicitudDatos[] | null>(null);
  const [tipo, setTipo] = useState<TipoSolicitudDatos>('CONSULTA');
  const [detalle, setDetalle] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    api.listSolicitudesDatos(token).then(setSolicitudes).catch(() => setError('No se pudieron cargar tus solicitudes'));
  }, [token]);

  const enviar = async (event: React.FormEvent) => {
    event.preventDefault();
    setEnviando(true);
    setError('');
    setAviso('');
    try {
      const nueva = await api.crearSolicitudDatos(token, { tipo, detalle });
      setSolicitudes((s) => [nueva, ...(s ?? [])]);
      setDetalle('');
      setAviso(`Radicamos tu solicitud #${nueva.id}. Te responderemos a más tardar el ${fecha(nueva.fechaLimite)}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo radicar la solicitud');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="onboarding-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="mis-datos-title">
      <div className="onboarding-modal-card doc-modal-card mis-docs animate-fadeIn">
        <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Cerrar">✕</button>
        <h2 id="mis-datos-title">Mis datos personales</h2>
        <p className="mis-docs-intro">Puedes consultar, actualizar, corregir o pedir que eliminemos tus datos, o revocar tu autorización. Lee la <a href={ENLACE_POLITICA}>política de tratamiento de datos</a>.</p>

        <form className="mis-datos-form" onSubmit={enviar}>
          <label htmlFor="mis-datos-tipo">¿Qué necesitas?</label>
          <select id="mis-datos-tipo" className="portal-input-text" value={tipo} onChange={(e) => setTipo(e.target.value as TipoSolicitudDatos)}>
            {TIPOS.map((t) => <option key={t.tipo} value={t.tipo}>{t.texto}</option>)}
          </select>
          <label htmlFor="mis-datos-detalle">Cuéntanos el detalle</label>
          <textarea id="mis-datos-detalle" className="portal-input-text" rows={3} minLength={10} maxLength={3000} required value={detalle} onChange={(e) => setDetalle(e.target.value)}
            placeholder={tipo === 'RECTIFICACION' ? 'Ej.: mi número de celular correcto es…' : 'Escribe aquí tu solicitud'} />
          {tipo === 'SUPRESION' || tipo === 'REVOCATORIA'
            ? <small>Si tienes un crédito con saldo, debemos conservar los datos necesarios para administrarlo hasta que termine.</small>
            : null}
          <button type="submit" className="portal-btn-primary" disabled={enviando || detalle.trim().length < 10}>{enviando ? 'Enviando…' : 'Enviar solicitud'}</button>
        </form>
        {aviso && <p className="mis-datos-aviso" role="status">{aviso}</p>}
        {error && <p className="mis-docs-error" role="alert">{error}</p>}

        {solicitudes && solicitudes.length > 0 && (
          <ul className="mis-docs-list mis-datos-lista">
            {solicitudes.map((s) => (
              <li key={s.id} className={`mis-doc estado-${s.estado === 'RESPONDIDA' ? 'aprobado' : 'pendiente'}`}>
                <div className="mis-doc-info">
                  <strong>#{s.id} · {s.tipoNombre}</strong>
                  <small>Radicada el {fecha(s.fecha)}{s.estado === 'RADICADA' ? ` · respuesta a más tardar el ${fecha(s.fechaLimite)}` : ''}</small>
                  {s.respuesta && <p className="mis-datos-respuesta">{s.respuesta}</p>}
                </div>
                <span className="mis-doc-estado">{s.estado === 'RESPONDIDA' ? 'Respondida' : 'En trámite'}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
