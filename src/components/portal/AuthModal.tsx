import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BadgeCheck, Eye, EyeOff, FileSignature, ShieldCheck, Wallet, X } from 'lucide-react';
import type { PortalCatalogs } from '../../api';
import { bannerStyle, BrandMark, useBranding } from '../../branding';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: 'login' | 'registro' | 'forgot' | 'reset';
  catalogs: PortalCatalogs;
  onLogin: (identificacion: string, password: string) => Promise<boolean>;
  onRegister: (data: any) => Promise<boolean>;
  onForgotPassword: (correo: string) => Promise<boolean>;
  onResetPassword: (password: string) => Promise<unknown>;
  /** Result of opening the activation link */
  aviso?: { ok: boolean; texto: string } | null;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  initialMode = 'login',
  catalogs,
  onLogin,
  onRegister,
  onForgotPassword,
  onResetPassword,
  aviso
}) => {
  const [mode, setMode] = useState<'login' | 'registro' | 'forgot' | 'reset'>(initialMode);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState(aviso && !aviso.ok ? aviso.texto : '');
  const [successMessage, setSuccessMessage] = useState(aviso?.ok ? aviso.texto : '');

  // Login form
  const [loginIdentificacion, setLoginIdentificacion] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Register form
  const defaultTipId = catalogs.tiposIdentificacion.find(t => t.sigla === 'CC' || t.descripcion.toLowerCase().includes('ciudadan'))?.id
    || catalogs.tiposIdentificacion[0]?.id
    || 6;
  const [regTipoDoc, setRegTipoDoc] = useState(String(defaultTipId));

  React.useEffect(() => {
    if (catalogs.tiposIdentificacion.length > 0) {
      const cc = catalogs.tiposIdentificacion.find(t => t.sigla === 'CC' || t.descripcion.toLowerCase().includes('ciudadan'));
      setRegTipoDoc(String(cc?.id || catalogs.tiposIdentificacion[0].id));
    }
  }, [catalogs.tiposIdentificacion]);

  const [regIdentificacion, setRegIdentificacion] = useState('');
  const [regPrimerNombre, setRegPrimerNombre] = useState('');
  const [regSegundoNombre, setRegSegundoNombre] = useState('');
  const [regPrimerApellido, setRegPrimerApellido] = useState('');
  const [regSegundoApellido, setRegSegundoApellido] = useState('');
  const [regTelefono, setRegTelefono] = useState('');
  const [regCorreo, setRegCorreo] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regAutoriza, setRegAutoriza] = useState(false);
  const [showRegPassword, setShowRegPassword] = useState(false);

  // Forgot form
  const [forgotCorreo, setForgotCorreo] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const branding = useBranding();

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginIdentificacion.trim() || !loginPassword.trim()) {
      setErrorMessage('Ingresa tu identificación y contraseña.');
      return;
    }
    setLoading(true);
    setErrorMessage('');
    try {
      const ok = await onLogin(loginIdentificacion, loginPassword);
      if (ok) {
        onClose();
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Credenciales incorrectas. Verifica tu número y contraseña.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regIdentificacion.trim() || !regPrimerNombre.trim() || !regPrimerApellido.trim()) {
      setErrorMessage('Por favor completa todos los campos requeridos (*).');
      return;
    }
    if (!regCorreo.trim() || !regCorreo.includes('@')) {
      setErrorMessage('Ingresa un correo electrónico válido.');
      return;
    }
    if (regPassword.length < 8) {
      setErrorMessage('La contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (!regAutoriza) {
      setErrorMessage('Para crear tu cuenta debes autorizar el tratamiento de tus datos personales.');
      return;
    }

    setLoading(true);
    setErrorMessage('');
    try {
      const ok = await onRegister({
        idTipoIdentificacion: Number(regTipoDoc) || defaultTipId,
        identificacion: regIdentificacion,
        primerNombre: regPrimerNombre,
        segundoNombre: regSegundoNombre || null,
        primerApellido: regPrimerApellido,
        segundoApellido: regSegundoApellido || null,
        telefono: regTelefono || null,
        correo: regCorreo,
        password: regPassword,
        autorizaTratamiento: true
      });
      if (ok) {
        setSuccessMessage('¡Cuenta creada con éxito! Ya puedes iniciar sesión con tus credenciales.');
        setMode('login');
        setLoginIdentificacion(regIdentificacion);
        // The next "Crear Cuenta" starts empty.
        [setRegIdentificacion, setRegPrimerNombre, setRegSegundoNombre, setRegPrimerApellido, setRegSegundoApellido, setRegTelefono, setRegCorreo, setRegPassword].forEach((clear) => clear(''));
        setRegAutoriza(false);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'No se pudo crear la cuenta.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotCorreo.trim()) {
      setErrorMessage('Ingresa tu correo electrónico.');
      return;
    }
    setLoading(true);
    setErrorMessage('');
    try {
      await onForgotPassword(forgotCorreo);
      setSuccessMessage('Si tu correo está registrado, recibirás un enlace con instrucciones para restablecer tu contraseña.');
    } catch (err: any) {
      setErrorMessage(err.message || 'No se pudo procesar la solicitud.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage('');
    try {
      await onResetPassword(newPassword);
      setNewPassword('');
      setSuccessMessage('Tu contraseña fue cambiada y tu cuenta está activa. Ya puedes iniciar sesión.');
      setMode('login');
    } catch (err: any) {
      setErrorMessage(err.message || 'No se pudo cambiar la contraseña.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="onboarding-modal-overlay auth-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="auth-modal-card auth-split" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button type="button" className="modal-close-btn auth-close" onClick={onClose} aria-label="Cerrar">
          <X size={16} aria-hidden="true" />
        </button>

        {/* Brand panel (hidden on phones) */}
        <aside className="auth-brand" style={bannerStyle(branding)} aria-hidden="true">
          <div className="auth-brand-top">
            <BrandMark branding={branding} className="auth-brand-mark" imgClassName="auth-brand-logo" />
            <div><strong>{branding.nombreComercial}</strong><span>Portal de clientes</span></div>
          </div>
          <div className="auth-brand-copy">
            <h2>Tu crédito de libranza, en línea.</h2>
            <p>Sigue tu solicitud en tiempo real y gestiona tus créditos sin filas ni papeles.</p>
          </div>
          <ul className="auth-brand-list">
            <li><BadgeCheck size={18} /> <span>Consulta el estado de cada etapa</span></li>
            <li><FileSignature size={18} /> <span>Firma tus documentos desde el celular</span></li>
            <li><Wallet size={18} /> <span>Cuotas descontadas de tu nómina</span></li>
          </ul>
          <p className="auth-brand-secure"><ShieldCheck size={15} /> Conexión cifrada · Tus datos están protegidos</p>
        </aside>

        <div className="auth-main">
        {/* Tab Switcher */}
        <div className="auth-tabs-header" role="tablist">
          <button
            type="button"
            className={`auth-tab-btn ${mode === 'login' ? 'active' : ''}`}
            onClick={() => {
              setMode('login');
              setErrorMessage('');
              setSuccessMessage('');
            }}
          >
            Iniciar Sesión
          </button>
          <button
            type="button"
            className={`auth-tab-btn ${mode === 'registro' ? 'active' : ''}`}
            onClick={() => {
              setMode('registro');
              setErrorMessage('');
              setSuccessMessage('');
            }}
          >
            Crear Cuenta
          </button>
        </div>

        {/* Notification Alerts */}
        {errorMessage && (
          <div className="onboarding-error-banner">
            <span role="alert">{errorMessage}</span>
          </div>
        )}
        {successMessage && (
          <div className="onboarding-success-banner">
            <span role="status">{successMessage}</span>
          </div>
        )}

        {/* ================= LOGIN FORM ================= */}
        {mode === 'login' && (
          <form className="auth-form animate-fadeIn" onSubmit={handleLoginSubmit}>
            <div className="auth-header-copy">
              <h3 id="auth-title">Ingresa a tu cuenta</h3>
              <p>Consulta el estado de tus solicitudes y gestiona tus créditos activos.</p>
            </div>

            <div className="form-field full-width">
              <label className="field-label-bold" htmlFor="auth-login-id">Cédula o correo</label>
              <input
                id="auth-login-id"
                type="text"
                className="portal-input-text"
                placeholder="Ej. 1020304050 o usuario@correo.com"
                value={loginIdentificacion}
                onChange={(e) => setLoginIdentificacion(e.target.value)}
                autoComplete="username"
                required
              />
            </div>

            <div className="form-field full-width">
              <div className="label-with-value">
                <label className="field-label-bold" htmlFor="auth-login-pass">Contraseña</label>
                <button
                  type="button"
                  className="link-subtle-small"
                  onClick={() => {
                    setMode('forgot');
                    setErrorMessage('');
                    setSuccessMessage('');
                  }}
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
              <div className="password-input-wrapper">
                <input
                  id="auth-login-pass"
                  type={showLoginPassword ? 'text' : 'password'}
                  className="portal-input-text"
                  placeholder="Tu contraseña"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="btn-toggle-eye"
                  onClick={() => setShowLoginPassword(!showLoginPassword)}
                  aria-label={showLoginPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  {showLoginPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="portal-btn-primary full-width"
              disabled={loading}
            >
              {loading ? 'Ingresando…' : <>Iniciar sesión <ArrowRight size={17} aria-hidden="true" /></>}
            </button>

            <div className="auth-switch-note">
              <span>¿No tienes una cuenta aún?</span>{' '}
              <button
                type="button"
                className="link-btn-text"
                onClick={() => setMode('registro')}
              >
                Regístrate aquí
              </button>
            </div>
            {branding.urlAdmin && (
              <div className="auth-switch-note">
                <span>¿Eres empresa o vendedor?</span>{' '}
                <a className="link-btn-text" href={branding.urlAdmin}>Ingresa aquí</a>
              </div>
            )}
          </form>
        )}

        {/* ================= REGISTER FORM ================= */}
        {mode === 'registro' && (
          <form className="auth-form animate-fadeIn" onSubmit={handleRegisterSubmit}>
            <div className="auth-header-copy">
              <h3 id="auth-title">Crea tu cuenta de cliente</h3>
              <p>Regístrate en un minuto y accede a tu simulador y solicitudes.</p>
            </div>

            <div className="two-cols-compact">
              <div className="form-field">
                <label className="field-label-bold">Tipo Doc *</label>
                <select
                  className="portal-input-select"
                  value={regTipoDoc}
                  onChange={(e) => setRegTipoDoc(e.target.value)}
                >
                  {catalogs.tiposIdentificacion.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.sigla}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label className="field-label-bold">Identificación *</label>
                <input
                  type="text"
                  className="portal-input-text"
                  placeholder="No. documento"
                  value={regIdentificacion}
                  onChange={(e) => setRegIdentificacion(e.target.value.replace(/\D/g, ''))}
                  required
                />
              </div>
            </div>

            <div className="two-cols-compact">
              <div className="form-field">
                <label className="field-label-bold">Primer Nombre *</label>
                <input
                  type="text"
                  className="portal-input-text"
                  placeholder="Nombre"
                  value={regPrimerNombre}
                  onChange={(e) => setRegPrimerNombre(e.target.value)}
                  required
                />
              </div>
              <div className="form-field">
                <label className="field-label-bold">Primer Apellido *</label>
                <input
                  type="text"
                  className="portal-input-text"
                  placeholder="Apellido"
                  value={regPrimerApellido}
                  onChange={(e) => setRegPrimerApellido(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="two-cols-compact">
              <div className="form-field">
                <label className="field-label-bold">Teléfono Celular *</label>
                <input
                  type="tel"
                  className="portal-input-text"
                  placeholder="310 123 4567"
                  value={regTelefono}
                  onChange={(e) => setRegTelefono(e.target.value)}
                  required
                />
              </div>
              <div className="form-field">
                <label className="field-label-bold">Correo Electrónico *</label>
                <input
                  type="email"
                  className="portal-input-text"
                  placeholder="correo@ejemplo.com"
                  value={regCorreo}
                  onChange={(e) => setRegCorreo(e.target.value.toLowerCase())}
                  required
                />
              </div>
            </div>

            <div className="form-field full-width">
              <label className="field-label-bold">Crea tu Contraseña *</label>
              <div className="password-input-wrapper">
                <input
                  type={showRegPassword ? 'text' : 'password'}
                  className="portal-input-text"
                  placeholder="Mínimo 8 caracteres"
                  autoComplete="new-password"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="btn-toggle-eye"
                  onClick={() => setShowRegPassword(!showRegPassword)}
                  aria-label={showRegPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  {showRegPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                </button>
              </div>
            </div>

            <label className="checkbox-custom-row">
              <input type="checkbox" checked={regAutoriza} onChange={(e) => setRegAutoriza(e.target.checked)} required />
              <span>
                Autorizo el tratamiento de mis datos personales, incluida la consulta en centrales de información crediticia, según la <a href="#politica-datos">Política de Tratamiento de Datos</a>.
              </span>
            </label>

            <button
              type="submit"
              className="portal-btn-primary full-width"
              disabled={loading}
            >
              {loading ? 'Creando cuenta...' : 'Crear Mi Cuenta ➔'}
            </button>

            <div className="auth-switch-note">
              <span>¿Ya tienes cuenta?</span>{' '}
              <button
                type="button"
                className="link-btn-text"
                onClick={() => setMode('login')}
              >
                Inicia sesión aquí
              </button>
            </div>
          </form>
        )}

        {/* ================= NEW PASSWORD (email link) ================= */}
        {mode === 'reset' && (
          <form className="auth-form animate-fadeIn" onSubmit={handleResetSubmit}>
            <div className="auth-header-copy">
              <h3 id="auth-title">Crea tu nueva contraseña</h3>
              <p>Debe tener al menos 8 caracteres.</p>
            </div>

            <div className="form-field full-width">
              <label className="field-label-bold" htmlFor="auth-new-pass">Nueva contraseña</label>
              <div className="password-input-wrapper">
                <input
                  id="auth-new-pass"
                  type={showNewPassword ? 'text' : 'password'}
                  className="portal-input-text"
                  autoComplete="new-password"
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="btn-toggle-eye"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  aria-label={showNewPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  {showNewPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                </button>
              </div>
            </div>

            <button type="submit" className="portal-btn-primary full-width" disabled={loading}>
              {loading ? 'Guardando…' : 'Guardar contraseña'}
            </button>

            <div className="auth-switch-note">
              <button type="button" className="link-btn-text" onClick={() => { setMode('forgot'); setErrorMessage(''); }}>Solicitar un enlace nuevo</button>
            </div>
          </form>
        )}

        {/* ================= FORGOT PASSWORD FORM ================= */}
        {mode === 'forgot' && (
          <form className="auth-form animate-fadeIn" onSubmit={handleForgotSubmit}>
            <div className="auth-header-copy">
              <h3 id="auth-title">Recupera tu contraseña</h3>
              <p>Ingresa el correo electrónico con el que te registraste y te enviaremos un enlace seguro para restablecerla.</p>
            </div>

            <div className="form-field full-width">
              <label className="field-label-bold" htmlFor="auth-forgot-mail">Correo registrado</label>
              <input
                id="auth-forgot-mail"
                type="email"
                autoComplete="email"
                className="portal-input-text"
                placeholder="ejemplo@correo.com"
                value={forgotCorreo}
                onChange={(e) => setForgotCorreo(e.target.value.toLowerCase())}
                required
              />
            </div>

            <button
              type="submit"
              className="portal-btn-primary full-width"
              disabled={loading}
            >
              {loading ? 'Enviando…' : <>Enviar enlace de recuperación <ArrowRight size={17} aria-hidden="true" /></>}
            </button>

            <div className="auth-switch-note">
              <button
                type="button"
                className="link-btn-text"
                onClick={() => setMode('login')}
              >
                <ArrowLeft size={15} aria-hidden="true" /> Volver a iniciar sesión
              </button>
            </div>
          </form>
        )}
        </div>
      </div>
    </div>
  );
};
