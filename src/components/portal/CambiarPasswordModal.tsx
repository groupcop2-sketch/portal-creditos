import React, { useEffect, useState } from 'react';
import { api } from '../../api';

/** The signed-in client changes their own password; the current one is required. `obligatorio`: first login, it cannot be dismissed. */
export const CambiarPasswordModal: React.FC<{ token: string; onClose: () => void; obligatorio?: boolean }> = ({ token, onClose, obligatorio }) => {
  const [form, setForm] = useState({ actual: '', nueva: '', repetir: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [listo, setListo] = useState(false);

  useEffect(() => {
    if (obligatorio) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, obligatorio]);

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.nueva !== form.repetir) return setError('Las dos contraseñas nuevas no coinciden.');
    setLoading(true);
    setError('');
    try {
      await api.cambiarPasswordPortal(token, { actual: form.actual, nueva: form.nueva });
      setListo(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña');
    } finally {
      setLoading(false);
    }
  };

  const campo = (k: keyof typeof form, label: string, autoComplete: string, minLength?: number) => (
    <div className="form-field full-width">
      <label className="field-label-bold" htmlFor={`clave-${k}`}>{label}</label>
      <input id={`clave-${k}`} type="password" className="portal-input-text" required minLength={minLength} autoFocus={k === 'actual'}
        autoComplete={autoComplete} value={form[k]} onChange={(e) => setForm((c) => ({ ...c, [k]: e.target.value }))} />
    </div>
  );

  return (
    <div className="onboarding-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="clave-title">
      <div className="onboarding-modal-card doc-modal-card mis-docs clave-modal animate-fadeIn">
        {!obligatorio && <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Cerrar">✕</button>}
        <h2 id="clave-title">Cambiar contraseña</h2>
        {obligatorio && !listo && <p className="mis-docs-intro">Es tu primer ingreso: cambia la contraseña temporal por una propia para continuar.</p>}
        {listo ? (
          <>
            <p className="mis-docs-intro" role="status">Tu contraseña quedó actualizada. Úsala la próxima vez que ingreses.</p>
            <button type="button" className="portal-btn-primary" onClick={onClose}>Listo</button>
          </>
        ) : (
          <form className="auth-form" onSubmit={guardar}>
            {error && <div className="onboarding-error-banner"><span role="alert">{error}</span></div>}
            {campo('actual', obligatorio ? 'Contraseña temporal' : 'Contraseña actual', 'current-password')}
            {campo('nueva', 'Contraseña nueva (mínimo 8 caracteres)', 'new-password', 8)}
            {campo('repetir', 'Repite la contraseña nueva', 'new-password', 8)}
            <button type="submit" className="portal-btn-primary" disabled={loading}>{loading ? 'Guardando…' : 'Cambiar contraseña'}</button>
          </form>
        )}
      </div>
    </div>
  );
};
