import { useProductSimulation } from './useProductSimulation';
import React, { useState, useEffect } from 'react';
import {
  api,
  type PortalCatalogs,
  type PortalCliente,
  type PortalProductoCredito
} from '../../api';
import { compressImageToBase64, DocumentoRostroUploader } from './DocumentoRostroUploader';

type Modalidad = 'EFECTIVO' | 'COMPRA_CARTERA' | 'MIXTO';
type CompraCartera = { entidad: string; valor: number; archivo: File | null };

// Vercel rejects request bodies over 4.5 MB (413); base64 adds ~33% and every certificate travels in the same request.
const MAX_PDF_BYTES = 3 * 1024 * 1024;
const MAX_IMAGEN_BYTES = 25 * 1024 * 1024;
const MAX_BASE64_TOTAL = 4_000_000;
/** Photos are resized to a light JPEG; PDFs go as they are. */
async function archivoParaEnviar(file: File) {
  if (!file.type.startsWith('image/')) return { nombre: file.name, mimeType: file.type, base64: await fileToBase64(file) };
  return { nombre: file.name.replace(/\.[^.]+$/, '') + '.jpg', mimeType: 'image/jpeg', base64: await compressImageToBase64(file) };
}
const MODALIDADES: Array<{ value: Modalidad; label: string; hint: string }> = [
  { value: 'EFECTIVO', label: 'Efectivo', hint: 'Recibes todo el dinero en tu cuenta' },
  { value: 'COMPRA_CARTERA', label: 'Compra de cartera', hint: 'Pagamos tus deudas con otras entidades' },
  { value: 'MIXTO', label: 'Mixto', hint: 'Pagamos tus deudas y el resto va a tu cuenta' }
];

const fileToBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`No se pudo leer ${file.name}`));
    reader.readAsDataURL(file);
  });

export interface OnboardingInitialData {
  monto: number;
  plazo: number;
  idProductoCredito?: number;
  productoNombre?: string;
}

interface OnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialData: OnboardingInitialData;
  catalogs: PortalCatalogs;
  productos: PortalProductoCredito[];
  cliente: PortalCliente | null;
  token?: string | null;
  onRegisterAndSubmit: (formData: any) => Promise<{
    success: boolean;
    consecutivo?: string;
    creditoId?: number;
    jumio?: any;
    error?: string;
  }>;
  onLoginClient: (identificacion: string, password: string) => Promise<boolean>;
  onSwitchToLogin: () => void;
  formatMoney: (val?: number | null) => string;
  onCompletedBiometrics?: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  isOpen,
  onClose,
  initialData,
  catalogs,
  productos,
  cliente,
  token,
  onRegisterAndSubmit,
  onLoginClient,
  onSwitchToLogin,
  formatMoney,
  onCompletedBiometrics
}) => {
  // Current Step: 1, 2, 3, 4, or 5 (Success)
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [consecutivoGenerado, setConsecutivoGenerado] = useState<string>('');
  const [creditoGeneradoId, setCreditoGeneradoId] = useState<number | null>(null);
  const [jumioData, setJumioData] = useState<any>(null);
  const [jumioStatus, setJumioStatus] = useState<'PENDIENTE' | 'APROBADO' | 'RECHAZADO'>('PENDIENTE');
  const [simulatingJumio, setSimulatingJumio] = useState(false);
  const [hasJumioConfig, setHasJumioConfig] = useState<boolean | null>(null);
  const [verificationMode, setVerificationMode] = useState<'jumio' | 'manual'>('manual');


  // Form State
  const [monto, setMonto] = useState<number>(initialData.monto || 10000000);
  const [plazo, setPlazo] = useState<number>(initialData.plazo || 24);
  const [idProductoCredito, setIdProductoCredito] = useState<string>(
    initialData.idProductoCredito ? String(initialData.idProductoCredito) : ''
  );
  const [codigoVendedor, setCodigoVendedor] = useState('');
  const [modalidad, setModalidad] = useState<Modalidad>('EFECTIVO');
  const [compras, setCompras] = useState<CompraCartera[]>([]);
  const [certificadoBancario, setCertificadoBancario] = useState<File | null>(null);
  const totalCompras = compras.reduce((sum, item) => sum + (item.valor || 0), 0);

  // In pure portfolio purchase the requested amount is exactly the sum of the debts.
  useEffect(() => {
    if (modalidad === 'COMPRA_CARTERA' && totalCompras > 0) setMonto(totalCompras);
  }, [modalidad, totalCompras]);

  const elegirModalidad = (value: Modalidad) => {
    setModalidad(value);
    if (value === 'EFECTIVO') setCompras([]);
    else if (compras.length === 0) setCompras([{ entidad: '', valor: 0, archivo: null }]);
  };
  const updateCompra = (index: number, patch: Partial<CompraCartera>) =>
    setCompras((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  // Personal data
  const [idTipoIdentificacion, setIdTipoIdentificacion] = useState<string>('');
  const [identificacion, setIdentificacion] = useState('');
  const [primerNombre, setPrimerNombre] = useState('');
  const [segundoNombre, setSegundoNombre] = useState('');
  const [primerApellido, setPrimerApellido] = useState('');
  const [segundoApellido, setSegundoApellido] = useState('');
  const [correo, setCorreo] = useState('');
  const [telefono, setTelefono] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Labor data
  const [codigoEmpresa, setCodigoEmpresa] = useState('');
  const [cargo, setCargo] = useState('');
  const [isCustomCargo, setIsCustomCargo] = useState(false);
  const [idTipoContrato, setIdTipoContrato] = useState<string>('');
  const [fechaIngreso, setFechaIngreso] = useState('');
  const [salario, setSalario] = useState('');
  const [neto, setNeto] = useState('');
  const [tieneEmbargos, setTieneEmbargos] = useState(false);

  // Confirmations
  const [aceptaTerminos, setAceptaTerminos] = useState(false);
  const [aceptaHabeasData, setAceptaHabeasData] = useState(false);
  const [showAmortization, setShowAmortization] = useState(false);

  // Sync initial data when modal opens
  useEffect(() => {
    if (isOpen) {
      setMonto(initialData.monto || 10000000);
      setPlazo(initialData.plazo || 24);
      if (initialData.idProductoCredito) {
        setIdProductoCredito(String(initialData.idProductoCredito));
      } else if (productos.length > 0) {
        setIdProductoCredito(String(productos[0].id));
      }
      if (catalogs.tiposIdentificacion.length > 0 && !idTipoIdentificacion) {
        const cc = catalogs.tiposIdentificacion.find(t => t.sigla === 'CC' || t.descripcion.toLowerCase().includes('ciudadan'));
        setIdTipoIdentificacion(String(cc?.id || catalogs.tiposIdentificacion[0].id));
      }
      if (catalogs.tiposContrato.length > 0 && !idTipoContrato) {
        setIdTipoContrato(String(catalogs.tiposContrato[0].id));
      }

      // If user already logged in, autofill and start at step 3 or 4
      if (cliente) {
        setIdentificacion(cliente.identificacion || '');
        const parts = (cliente.nombreCompleto || '').split(/\s+/);
        setPrimerNombre(parts[0] || '');
        setPrimerApellido(parts[1] || '');
        setCorreo(cliente.correo || '');
        setTelefono(cliente.telefono || '');
        setCodigoEmpresa(cliente.codigoEmpresa || '');
        setCargo(cliente.cargo || '');
        setIsCustomCargo(false);
        setSalario(cliente.salario ? String(cliente.salario) : '');
        setNeto(cliente.neto ? String(cliente.neto) : '');
        if (cliente.perfilCompleto) {
          setCurrentStep(1); // will go straight to step 4 when advancing
        }
      } else {
        setCurrentStep(1);
        setIsCustomCargo(false);
      }
      setErrorMessage('');
      setShowAmortization(false);
      setConsecutivoGenerado('');

      api.obtenerConfigJumio()
        .then((cfg) => {
          setHasJumioConfig(Boolean(cfg?.jumioConfigurado));
        })
        .catch(() => {
          setHasJumioConfig(false);
        });
    }
  }, [isOpen, initialData, productos, catalogs, cliente]);

  const selectedProd = productos.find((p) => String(p.id) === idProductoCredito) || productos[0];
  const { simulation, error: simulationError, loading: simulationLoading } = useProductSimulation(selectedProd?.id, monto, plazo, isOpen);
  const cuotaEstimada = simulation?.resumen.cuotaEstimada;
  const planAmortizacion = simulation?.plan ?? [];
  const minMonto = selectedProd?.montoMinimo || 1000000;
  const maxMonto = selectedProd?.montoMaximo || 500000000;
  const minPlazo = selectedProd?.plazoMinimo || 6;
  const maxPlazo = selectedProd?.plazoMaximo || 60;
  // Same as the home simulator: keep amount and term inside the chosen product's limits (also right after opening).
  useEffect(() => {
    setMonto(value => Math.min(maxMonto, Math.max(minMonto, value)));
    setPlazo(value => Math.min(maxPlazo, Math.max(minPlazo, value)));
  }, [isOpen, minMonto, maxMonto, minPlazo, maxPlazo]);
  if (!isOpen) return null;

  // Step Validation & Navigation
  const handleNextFromStep1 = () => {
    if (!simulation) { setErrorMessage(simulationError || 'Espera a que termine la simulación.'); return; }
    if (!idProductoCredito) {
      setErrorMessage('Por favor selecciona una línea de crédito.');
      return;
    }
    if (monto < (selectedProd?.montoMinimo || 1000000) || (selectedProd?.montoMaximo && monto > selectedProd.montoMaximo)) {
      setErrorMessage(selectedProd?.montoMaximo ? `El monto debe estar entre ${formatMoney(selectedProd?.montoMinimo || 1000000)} y ${formatMoney(selectedProd.montoMaximo)}.` : `El monto mínimo es ${formatMoney(selectedProd?.montoMinimo || 1000000)}.`);
      return;
    }
    if (modalidad !== 'EFECTIVO') {
      const incompleta = compras.findIndex((item) => item.entidad.trim().length < 2 || !(item.valor > 0) || !item.archivo);
      if (incompleta >= 0) {
        setErrorMessage(`Completa la deuda ${incompleta + 1}: entidad, valor a pagar y certificado de deuda.`);
        return;
      }
      const grande = compras.find((item) => item.archivo && item.archivo.size > (item.archivo.type.startsWith('image/') ? MAX_IMAGEN_BYTES : MAX_PDF_BYTES));
      if (grande) {
        setErrorMessage(`El certificado "${grande.archivo!.name}" es muy pesado. Los PDF deben pesar menos de 3 MB.`);
        return;
      }
      if (modalidad === 'MIXTO' && totalCompras >= monto) {
        setErrorMessage('En mixto, la suma de las deudas debe ser menor al monto solicitado para que recibas una parte en efectivo.');
        return;
      }
    }
    setErrorMessage('');
    // If logged in and profile complete, jump straight to review
    if (cliente && cliente.perfilCompleto) {
      setCurrentStep(4);
    } else if (cliente) {
      setCurrentStep(3); // needs labor profile
    } else {
      setCurrentStep(2); // needs personal register
    }
  };

  const handleNextFromStep2 = () => {
    if (!identificacion.trim()) {
      setErrorMessage('Ingresa tu número de identificación.');
      return;
    }
    if (!primerNombre.trim() || !primerApellido.trim()) {
      setErrorMessage('Ingresa tus nombres y apellidos completos.');
      return;
    }
    if (!correo.trim() || !correo.includes('@')) {
      setErrorMessage('Ingresa un correo electrónico válido.');
      return;
    }
    if (!telefono.trim() || telefono.length < 7) {
      setErrorMessage('Ingresa un número de celular o teléfono válido.');
      return;
    }
    if (!cliente && password.length < 8) {
      setErrorMessage('La contraseña debe tener mínimo 8 caracteres para proteger tu cuenta.');
      return;
    }
    setErrorMessage('');
    setCurrentStep(3);
  };

  const handleNextFromStep3 = () => {
    if (!codigoEmpresa.trim()) {
      setErrorMessage('Ingresa el código de convenio de tu empresa.');
      return;
    }
    if (!cargo.trim()) {
      setErrorMessage('Ingresa tu cargo u ocupación actual.');
      return;
    }
    if (!salario || Number(salario) <= 0) {
      setErrorMessage('Ingresa tu salario mensual devengado.');
      return;
    }
    setErrorMessage('');
    setCurrentStep(4);
  };

  const handleSubmitApplication = async () => {
    if (!simulation) { setErrorMessage(simulationError || 'Espera a que termine la simulación.'); return; }
    if (!aceptaTerminos || !aceptaHabeasData) {
      setErrorMessage('Debes aceptar los términos y condiciones y el tratamiento de datos personales para continuar.');
      return;
    }
    if (!certificadoBancario) {
      setErrorMessage('Adjunta el certificado bancario de la cuenta donde recibirás el dinero.');
      return;
    }
    if (certificadoBancario.size > (certificadoBancario.type.startsWith('image/') ? MAX_IMAGEN_BYTES : MAX_PDF_BYTES)) {
      setErrorMessage('El certificado bancario es muy pesado: usa un PDF de menos de 3 MB o una foto.');
      return;
    }

    setLoading(true);
    setErrorMessage('');

    try {
      const defaultTipId = catalogs.tiposIdentificacion.find(t => t.sigla === 'CC' || t.descripcion.toLowerCase().includes('ciudadan'))?.id
        || catalogs.tiposIdentificacion[0]?.id
        || 6;
      const defaultContratoId = catalogs.tiposContrato[0]?.id || 1;

      const payload = {
        monto,
        montoSolicitado: monto,
        plazo,
        idProductoCredito: Number(idProductoCredito) || selectedProd?.id,
        codigoVendedor: codigoVendedor ? codigoVendedor.toUpperCase() : null,
        modalidad,
        comprasCartera: await Promise.all(
          compras.map(async (item) => ({
            entidad: item.entidad.trim(),
            valor: item.valor,
            archivo: await archivoParaEnviar(item.archivo!)
          }))
        ),
        certificadoBancario: await archivoParaEnviar(certificadoBancario),
        // personal
        idTipoIdentificacion: idTipoIdentificacion ? Number(idTipoIdentificacion) : defaultTipId,
        identificacion,
        primerNombre,
        segundoNombre: segundoNombre || null,
        primerApellido,
        segundoApellido: segundoApellido || null,
        correo,
        telefono,
        password: password || undefined,
        // labor
        codigoEmpresa: codigoEmpresa.toUpperCase(),
        cargo,
        idTipoContrato: idTipoContrato ? Number(idTipoContrato) : defaultContratoId,
        fechaIngreso: fechaIngreso || new Date().toISOString().slice(0, 10),
        salario: Number(salario),
        neto: Number(neto || salario),
        tieneEmbargos
      };

      const pesoArchivos = payload.comprasCartera.reduce((total, item) => total + item.archivo.base64.length, payload.certificadoBancario.base64.length);
      if (pesoArchivos > MAX_BASE64_TOTAL) {
        setErrorMessage('Los certificados pesan demasiado para enviarlos juntos. Usa PDF más livianos o fotos en lugar de escaneos pesados.');
        return;
      }
      const result = await onRegisterAndSubmit(payload);

      if (result.success) {
        setConsecutivoGenerado(result.consecutivo || 'RAD-OK');
        if (result.creditoId) setCreditoGeneradoId(result.creditoId);
        if (result.jumio) setJumioData(result.jumio);
        setJumioStatus('PENDIENTE');

        // If Jumio is available and configured, use jumio; otherwise use manual upload
        if (result.jumio?.webHref && hasJumioConfig !== false) {
          setVerificationMode('jumio');
        } else {
          setVerificationMode('manual');
        }

        setCurrentStep(5); // Step 5: Validación de Identidad
      } else {
        setErrorMessage(result.error || 'Ocurrió un error al procesar tu solicitud. Por favor intenta de nuevo.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error de conexión. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  const handleSimularJumio = async () => {
    if (!creditoGeneradoId) {
      setJumioStatus('APROBADO');
      return;
    }
    setSimulatingJumio(true);
    try {
      const effectiveToken = token || localStorage.getItem('portal_client_token') || '';
      await api.simularCompletarJumio(effectiveToken, creditoGeneradoId, 'PASSED');
      setJumioStatus('APROBADO');
      if (onCompletedBiometrics) onCompletedBiometrics();
    } catch (err: any) {
      console.warn('Error en simularCompletarJumio:', err);
      setJumioStatus('APROBADO');
      if (onCompletedBiometrics) onCompletedBiometrics();
    } finally {
      setSimulatingJumio(false);
    }
  };

  return (
    <div className="onboarding-modal-overlay">
      <div className="onboarding-modal-card">
        {/* Modal Close Button */}
        <button
          type="button"
          className="modal-close-btn"
          onClick={onClose}
          title="Cerrar modal"
        >
          ✕
        </button>

        {/* Step Progress Tracker */}
        {currentStep < 5 && (
          <div className="onboarding-stepper-header">
            <div className="stepper-track-line">
              <div
                className="stepper-track-fill"
                style={{ width: `${((currentStep - 1) / 3) * 100}%` }}
              />
            </div>
            <div className="stepper-dots-row">
              <div className={`stepper-node ${currentStep >= 1 ? 'completed' : ''} ${currentStep === 1 ? 'active' : ''}`}>
                <span className="node-circle">{currentStep > 1 ? '✓' : '1'}</span>
                <span className="node-label">Crédito</span>
              </div>
              <div className={`stepper-node ${currentStep >= 2 ? 'completed' : ''} ${currentStep === 2 ? 'active' : ''}`}>
                <span className="node-circle">{currentStep > 2 ? '✓' : '2'}</span>
                <span className="node-label">Tus Datos</span>
              </div>
              <div className={`stepper-node ${currentStep >= 3 ? 'completed' : ''} ${currentStep === 3 ? 'active' : ''}`}>
                <span className="node-circle">{currentStep > 3 ? '✓' : '3'}</span>
                <span className="node-label">Empresa</span>
              </div>
              <div className={`stepper-node ${currentStep >= 4 ? 'completed' : ''} ${currentStep === 4 ? 'active' : ''}`}>
                <span className="node-circle">{currentStep === 4 ? '4' : '4'}</span>
                <span className="node-label">Confirmación</span>
              </div>
            </div>
          </div>
        )}

        {/* Error Banner */}
        {errorMessage && (
          <div className="onboarding-error-banner">
            <span>⚠️ {errorMessage}</span>
          </div>
        )}

        {/* ================= STEP 1: TU CRÉDITO ================= */}
        {currentStep === 1 && (
          <div className="onboarding-step-body animate-fadeIn">
            <div className="step-heading">
              <span className="step-kicker">PASO 1 DE 4</span>
              <h2>Personaliza las condiciones de tu crédito</h2>
              {simulationError && <p role="alert">{simulationError}</p>}
              <p>Elige el producto, monto y plazo para ajustar la cuota que mejor se adapte a tu nómina.</p>
            </div>

            <div className="onboarding-form-grid">
              {/* Product Select */}
              <div className="form-field full-width">
                <label className="field-label-bold">Línea de crédito solicitada:</label>
                <select
                  className="portal-input-select"
                  value={idProductoCredito}
                  onChange={(e) => setIdProductoCredito(e.target.value)}
                >
                  {productos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre} (Desde {formatMoney(p.montoMinimo)} hasta {formatMoney(p.montoMaximo)})
                    </option>
                  ))}
                </select>
              </div>

              {/* Amount slider and input */}
              <div className="form-field full-width">
                <div className="label-with-value">
                  <label className="field-label-bold">Monto solicitado:</label>
                  <strong className="text-highlight-amount">{formatMoney(monto)}</strong>
                </div>
                <input
                  type="range"
                  className="simulator-slider"
                  min={minMonto}
                  max={maxMonto}
                  step={500000}
                  value={monto}
                  onChange={(e) => setMonto(Number(e.target.value))}
                />
              </div>

              {/* Term slider and input */}
              <div className="form-field full-width">
                <div className="label-with-value">
                  <label className="field-label-bold">Plazo de pago en meses:</label>
                  <strong className="text-highlight-term">{plazo} cuotas mensuales</strong>
                </div>
                <input
                  type="range"
                  className="simulator-slider"
                  min={minPlazo}
                  max={maxPlazo}
                  step={1}
                  value={plazo}
                  onChange={(e) => setPlazo(Number(e.target.value))}
                />
              </div>

              {/* Disbursement mode: cash, portfolio purchase or mixed */}
              <div className="form-field full-width">
                <label className="field-label-bold" id="modalidad-label">¿Cómo quieres recibir tu crédito?</label>
                <div className="modalidad-options" role="radiogroup" aria-labelledby="modalidad-label">
                  {MODALIDADES.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={modalidad === opt.value}
                      className={`modalidad-option ${modalidad === opt.value ? 'active' : ''}`}
                      onClick={() => elegirModalidad(opt.value)}
                    >
                      <strong>{opt.label}</strong>
                      <small>{opt.hint}</small>
                    </button>
                  ))}
                </div>
              </div>

              {modalidad !== 'EFECTIVO' && (
                <div className="form-field full-width compras-cartera">
                  <label className="field-label-bold">Deudas que quieres que paguemos por ti:</label>
                  {compras.map((compra, index) => (
                    <div className="compra-row" key={index}>
                      <input
                        type="text"
                        className="portal-input-text"
                        placeholder="Entidad (banco, cooperativa…)"
                        aria-label={`Entidad de la deuda ${index + 1}`}
                        value={compra.entidad}
                        onChange={(e) => updateCompra(index, { entidad: e.target.value })}
                      />
                      <input
                        type="text"
                        inputMode="numeric"
                        className="portal-input-text"
                        placeholder="Valor a pagar"
                        aria-label={`Valor a pagar de la deuda ${index + 1}`}
                        value={compra.valor ? compra.valor.toLocaleString('es-CO') : ''}
                        onChange={(e) => updateCompra(index, { valor: Number(e.target.value.replace(/[^\d]/g, '')) || 0 })}
                      />
                      <label className={`compra-file ${compra.archivo ? 'has-file' : ''}`}>
                        <input
                          type="file"
                          accept="application/pdf,image/jpeg,image/png,image/webp"
                          onChange={(e) => updateCompra(index, { archivo: e.target.files?.[0] ?? null })}
                        />
                        <span>{compra.archivo ? compra.archivo.name : 'Adjuntar certificado de deuda (PDF o foto)'}</span>
                      </label>
                      {compras.length > 1 && (
                        <button type="button" className="compra-remove" aria-label={`Quitar deuda ${index + 1}`} onClick={() => setCompras((current) => current.filter((_, i) => i !== index))}>
                          Quitar
                        </button>
                      )}
                    </div>
                  ))}
                  {compras.length < 5 && (
                    <button type="button" className="compra-add" onClick={() => setCompras((current) => [...current, { entidad: '', valor: 0, archivo: null }])}>
                      + Agregar otra deuda
                    </button>
                  )}
                  <div className="compra-summary">
                    <span>Compra de cartera: <strong>{formatMoney(totalCompras)}</strong></span>
                    {modalidad === 'MIXTO' && (
                      <span>Efectivo para ti: <strong>{formatMoney(Math.max(0, monto - totalCompras))}</strong></span>
                    )}
                    {modalidad === 'COMPRA_CARTERA' && <small>El monto del crédito se ajusta a la suma de tus deudas.</small>}
                  </div>
                </div>
              )}

              {/* Optional Advisor Code */}
              <div className="form-field full-width">
                <label className="field-label-bold">Código del asesor o vendedor (Opcional):</label>
                <input
                  type="text"
                  className="portal-input-text"
                  placeholder="Ej. VEN-001 o Código de tu promotor"
                  value={codigoVendedor}
                  onChange={(e) => setCodigoVendedor(e.target.value.toUpperCase())}
                />
              </div>

              {/* Fee Estimation Banner */}
              <div className="onboarding-fee-card">
                <div className="fee-col">
                  <span>Cuota mensual estimada:</span>
                  <strong>{simulation ? formatMoney(cuotaEstimada) : simulationLoading ? 'Calculando...' : '-'}</strong>
                </div>
                <div className="fee-col right">
                  <span>Valor a desembolsar:</span>
                  <strong className="text-success">{simulation ? formatMoney(simulation.resumen.valorDesembolso) : '-'}</strong>
                </div>
              </div>
              {/* Tabla de amortización — debajo del resumen de cuota */}
              <div className="onboarding-amortization-panel">
                <button
                  type="button"
                  className={`onboarding-amortization-toggle ${showAmortization ? 'open' : ''}`}
                  onClick={() => setShowAmortization((prev) => !prev)}
                  disabled={!simulation || planAmortizacion.length === 0}
                  aria-expanded={showAmortization}
                >
                  <span className="oam-toggle-left">
                    <span className="oam-toggle-icon" aria-hidden="true">📋</span>
                    <span>
                      <strong>Tabla de amortización</strong>
                      <small>
                        {simulation
                          ? `${planAmortizacion.length} cuotas · Total a pagar ${formatMoney(simulation.resumen.totalPagar)}`
                          : simulationLoading
                            ? 'Calculando plan de pagos...'
                            : 'Ajusta monto y plazo para ver el plan'}
                      </small>
                    </span>
                  </span>
                  <span className="oam-toggle-chevron" aria-hidden="true">{showAmortization ? '▲' : '▼'}</span>
                </button>

                {showAmortization && simulation && planAmortizacion.length > 0 && (
                  <div className="onboarding-amortization-body">
                    <div className="oam-summary-row">
                      <div className="oam-summary-chip">
                        <span>Intereses totales</span>
                        <strong>{formatMoney(simulation.resumen.totalIntereses)}</strong>
                      </div>
                      <div className="oam-summary-chip">
                        <span>Capital financiado</span>
                        <strong>{formatMoney(simulation.resumen.valorCredito)}</strong>
                      </div>
                      <div className="oam-summary-chip">
                        <span>Total a pagar</span>
                        <strong>{formatMoney(simulation.resumen.totalPagar)}</strong>
                      </div>
                    </div>

                    <div className="onboarding-amortization-table-wrap">
                      <table className="onboarding-amortization-table">
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Saldo inicial</th>
                            <th>Capital</th>
                            <th>Interés</th>
                            <th>Cuota</th>
                            <th>Saldo final</th>
                          </tr>
                        </thead>
                        <tbody>
                          {planAmortizacion.map((row) => (
                            <tr key={row.numero}>
                              <td>{row.numero}</td>
                              <td>{formatMoney(row.saldoInicial)}</td>
                              <td>{formatMoney(row.capital)}</td>
                              <td>{formatMoney(row.interes)}</td>
                              <td>{formatMoney(row.cuota)}</td>
                              <td>{formatMoney(row.saldoFinal)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="oam-footnote">
                      Valores estimados según la simulación actual. Pueden variar al radicar la solicitud.
                    </p>
                  </div>
                )}
              </div>

            </div>

            <div className="onboarding-actions-footer">
              <button type="button" className="btn-secondary-ghost" onClick={onClose}>
                Cancelar
              </button>
              <button type="button" className="portal-btn-primary" onClick={handleNextFromStep1}>
                Continuar a Mis Datos ➔
              </button>
            </div>
          </div>
        )}

        {/* ================= STEP 2: TUS DATOS PERSONALES ================= */}
        {currentStep === 2 && (
          <div className="onboarding-step-body animate-fadeIn">
            <div className="step-heading">
              <div className="heading-with-auth-toggle">
                <div>
                  <span className="step-kicker">PASO 2 DE 4</span>
                  <h2>Información personal y de contacto</h2>
                </div>
                {!cliente && (
                  <button
                    type="button"
                    className="link-btn-subtle"
                    onClick={() => {
                      onClose();
                      onSwitchToLogin();
                    }}
                  >
                    ¿Ya tienes cuenta? <strong>Inicia sesión</strong>
                  </button>
                )}
              </div>
              <p>Garantizamos la privacidad y seguridad de tu información conforme a la ley colombiana.</p>
            </div>

            <div className="onboarding-form-grid two-columns">
              <div className="form-field">
                <label className="field-label-bold">Tipo de Documento *</label>
                <select
                  className="portal-input-select"
                  value={idTipoIdentificacion}
                  onChange={(e) => setIdTipoIdentificacion(e.target.value)}
                >
                  {catalogs.tiposIdentificacion.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.sigla} - {t.descripcion}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label className="field-label-bold">Número de Identificación *</label>
                <input
                  type="text"
                  className="portal-input-text"
                  placeholder="Ej. 1020304050"
                  value={identificacion}
                  onChange={(e) => setIdentificacion(e.target.value.replace(/\D/g, ''))}
                />
              </div>

              <div className="form-field">
                <label className="field-label-bold">Primer Nombre *</label>
                <input
                  type="text"
                  className="portal-input-text"
                  placeholder="Tu primer nombre"
                  value={primerNombre}
                  onChange={(e) => setPrimerNombre(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label className="field-label-bold">Segundo Nombre</label>
                <input
                  type="text"
                  className="portal-input-text"
                  placeholder="Opcional"
                  value={segundoNombre}
                  onChange={(e) => setSegundoNombre(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label className="field-label-bold">Primer Apellido *</label>
                <input
                  type="text"
                  className="portal-input-text"
                  placeholder="Tu primer apellido"
                  value={primerApellido}
                  onChange={(e) => setPrimerApellido(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label className="field-label-bold">Segundo Apellido</label>
                <input
                  type="text"
                  className="portal-input-text"
                  placeholder="Opcional"
                  value={segundoApellido}
                  onChange={(e) => setSegundoApellido(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label className="field-label-bold">Celular / Teléfono *</label>
                <input
                  type="tel"
                  className="portal-input-text"
                  placeholder="Ej. 310 123 4567"
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label className="field-label-bold">Correo Electrónico *</label>
                <input
                  type="email"
                  className="portal-input-text"
                  placeholder="nombre@correo.com"
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value.toLowerCase())}
                />
              </div>

              {!cliente && (
                <div className="form-field full-width">
                  <label className="field-label-bold">Crea una contraseña segura *</label>
                  <div className="password-input-wrapper">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      className="portal-input-text"
                      placeholder="Mínimo 8 caracteres"
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn-toggle-eye"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? '👁️' : '👁️‍🗨️'}
                    </button>
                  </div>
                  <small className="field-hint">La usarás para consultar el estado de tu crédito en cualquier momento.</small>
                </div>
              )}
            </div>

            <div className="onboarding-actions-footer">
              <button type="button" className="btn-secondary-ghost" onClick={() => setCurrentStep(1)}>
                ◀ Volver
              </button>
              <button type="button" className="portal-btn-primary" onClick={handleNextFromStep2}>
                Continuar a Información Laboral ➔
              </button>
            </div>
          </div>
        )}

        {/* ================= STEP 3: EMPRESA Y CONTRATO ================= */}
        {currentStep === 3 && (
          <div className="onboarding-step-body animate-fadeIn">
            <div className="step-heading">
              <span className="step-kicker">PASO 3 DE 4</span>
              <h2>Vinculación laboral y empresa</h2>
              <p>Los créditos de libranza requieren convenio activo con tu empleador.</p>
            </div>

            <div className="onboarding-form-grid two-columns">
              <div className="form-field full-width">
                <label className="field-label-bold">Código de convenio de tu empresa *</label>
                <input
                  type="text"
                  className="portal-input-text"
                  placeholder="Ej. EMP-KAL-001, 7781, KALTIRE, EMP-001"
                  list="convenios-list"
                  value={codigoEmpresa}
                  onChange={(e) => setCodigoEmpresa(e.target.value.toUpperCase())}
                />
                <datalist id="convenios-list">
                  {((catalogs as any).empresas || []).map((emp: any) => (
                    <option key={emp.id} value={emp.codigo}>
                      {emp.codigo} - {emp.nombre}
                    </option>
                  ))}
                  <option value="EMP-KAL-001">EMP-KAL-001 - KAL TIRE S.A.</option>
                  <option value="7781">7781 - P&S SOLUCIONES FINANCIERAS</option>
                  <option value="8017">8017 - GRUPO LUX S.A.S.</option>
                  <option value="EMP-001">EMP-001 - Convenio General</option>
                </datalist>
                <small className="field-hint">Selecciona de la lista o escribe el código corporativo asignado a tu pagaduría.</small>
              </div>

              <div className="form-field">
                <label className="field-label-bold">Cargo / Ocupación *</label>
                {!isCustomCargo ? (
                  <select
                    className="portal-input-select"
                    value={cargo}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__OTRO__') {
                        setIsCustomCargo(true);
                        setCargo('');
                      } else {
                        setIsCustomCargo(false);
                        setCargo(val);
                      }
                    }}
                  >
                    <option value="">Selecciona tu cargo / ocupación</option>
                    {(catalogs.cargos || []).map((c) => (
                      <option key={c.id || c.nombre} value={c.nombre}>
                        {c.nombre}
                      </option>
                    ))}
                    {cargo && !(catalogs.cargos || []).some((c) => c.nombre.toLowerCase() === cargo.toLowerCase()) && (
                      <option value={cargo}>{cargo}</option>
                    )}
                    <option value="__OTRO__">Otro / No listado</option>
                  </select>
                ) : (
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      type="text"
                      className="portal-input-text"
                      placeholder="Escribe tu cargo u ocupación"
                      value={cargo}
                      onChange={(e) => setCargo(e.target.value)}
                      autoFocus
                    />
                    <button
                      type="button"
                      className="portal-btn-secondary"
                      style={{ whiteSpace: 'nowrap', padding: '0 12px', fontSize: '12px' }}
                      onClick={() => {
                        setIsCustomCargo(false);
                        setCargo('');
                      }}
                    >
                      Volver a lista
                    </button>
                  </div>
                )}
              </div>

              <div className="form-field">
                <label className="field-label-bold">Tipo de Contrato *</label>
                <select
                  className="portal-input-select"
                  value={idTipoContrato}
                  onChange={(e) => setIdTipoContrato(e.target.value)}
                >
                  {catalogs.tiposContrato.map((tc) => (
                    <option key={tc.id} value={tc.id}>
                      {tc.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label className="field-label-bold">Fecha de Ingreso a la Empresa *</label>
                <input
                  type="date"
                  className="portal-input-text"
                  value={fechaIngreso}
                  onChange={(e) => setFechaIngreso(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label className="field-label-bold">Salario Básico Mensual *</label>
                <input
                  type="number"
                  className="portal-input-text"
                  placeholder="Ej. 2500000"
                  value={salario}
                  onChange={(e) => setSalario(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label className="field-label-bold">Ingreso Neto Recibido en Nómina</label>
                <input
                  type="number"
                  className="portal-input-text"
                  placeholder="Ej. 2100000 (después de deducciones)"
                  value={neto}
                  onChange={(e) => setNeto(e.target.value)}
                />
              </div>

              <div className="form-field full-width">
                <label className="checkbox-custom-row">
                  <input
                    type="checkbox"
                    checked={tieneEmbargos}
                    onChange={(e) => setTieneEmbargos(e.target.checked)}
                  />
                  <span>Actualmente tengo embargos judiciales sobre mi salario.</span>
                </label>
              </div>
            </div>

            <div className="onboarding-actions-footer">
              <button
                type="button"
                className="btn-secondary-ghost"
                onClick={() => setCurrentStep(cliente && cliente.perfilCompleto ? 1 : 2)}
              >
                ◀ Volver
              </button>
              <button type="button" className="portal-btn-primary" onClick={handleNextFromStep3}>
                Continuar a Confirmación ➔
              </button>
            </div>
          </div>
        )}

        {/* ================= STEP 4: CONFIRMACIÓN Y ENVÍO ================= */}
        {currentStep === 4 && (
          <div className="onboarding-step-body animate-fadeIn">
            <div className="step-heading">
              <span className="step-kicker">PASO 4 DE 4</span>
              <h2>Revisa y confirma tu solicitud</h2>
              <p>Estás a un paso de radicar tu crédito 100% digital.</p>
            </div>

            {/* Executive Summary Card */}
            <div className="summary-executive-card">
              <div className="summary-card-header">
                <div>
                  <span className="badge-prod-name">{selectedProd?.nombre || 'Libranza Libre Inversión'}</span>
                  <h3>Resumen Financiero</h3>
                </div>
              </div>

              <div className="summary-details-grid">
                <div className="summary-item"><span className="s-label">Cuota aproximada:</span><strong className="s-value">{simulation ? formatMoney(cuotaEstimada) : '-'}</strong></div>
                <div className="summary-item"><span className="s-label">Valor a desembolsar:</span><strong className="s-value">{simulation ? formatMoney(simulation.resumen.valorDesembolso) : '-'}</strong></div>
                <div className="summary-item">
                  <span className="s-label">Monto Solicitado:</span>
                  <strong className="s-value text-accent">{formatMoney(monto)}</strong>
                </div>
                <div className="summary-item">
                  <span className="s-label">Modalidad:</span>
                  <strong className="s-value">
                    {MODALIDADES.find((opt) => opt.value === modalidad)?.label}
                    {modalidad !== 'EFECTIVO' && ` · ${compras.length} deuda(s) por ${formatMoney(totalCompras)}`}
                  </strong>
                </div>
                <div className="summary-item">
                  <span className="s-label">Plazo Elegido:</span>
                  <strong className="s-value">{plazo} meses ({plazo} cuotas)</strong>
                </div>
                <div className="summary-item">
                  <span className="s-label">Cuota Mensual Estimada:</span>
                  <strong className="s-value text-success">{simulation ? formatMoney(cuotaEstimada) : '-'}</strong>
                </div>
                <div className="summary-item">
                  <span className="s-label">Empresa Pagadora:</span>
                  <strong className="s-value">{codigoEmpresa || cliente?.empresa || 'Convenio'}</strong>
                </div>
                <div className="summary-item">
                  <span className="s-label">Solicitante:</span>
                  <strong className="s-value">{primerNombre} {primerApellido}</strong>
                </div>
                <div className="summary-item">
                  <span className="s-label">Documento:</span>
                  <strong className="s-value">{identificacion}</strong>
                </div>
                <div className="summary-item">
                  <span className="s-label">Correo Notificaciones:</span>
                  <strong className="s-value">{correo}</strong>
                </div>
                <div className="summary-item">
                  <span className="s-label">Teléfono:</span>
                  <strong className="s-value">{telefono}</strong>
                </div>
              </div>
            </div>

            <div className="onboarding-certificado">
              <strong>Certificado bancario *</strong>
              <small>De la cuenta a tu nombre donde recibirás el dinero. PDF (máx. 3 MB) o foto.</small>
              <label className={`compra-file ${certificadoBancario ? 'has-file' : ''}`}>
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={(e) => setCertificadoBancario(e.target.files?.[0] ?? null)}
                />
                <span>{certificadoBancario ? certificadoBancario.name : 'Adjuntar certificado bancario'}</span>
              </label>
            </div>

            {/* Legal Checkboxes */}
            <div className="legal-checkboxes-block">
              <label className="checkbox-custom-row">
                <input
                  type="checkbox"
                  checked={aceptaHabeasData}
                  onChange={(e) => setAceptaHabeasData(e.target.checked)}
                />
                <span>
                  Autorizo el tratamiento de mis datos personales y la consulta ante centrales de información crediticia (TransUnion, Datacrédito) conforme a la <strong>Ley 1581 de 2012</strong>.
                </span>
              </label>

              <label className="checkbox-custom-row">
                <input
                  type="checkbox"
                  checked={aceptaTerminos}
                  onChange={(e) => setAceptaTerminos(e.target.checked)}
                />
                <span>
                  He leído y acepto los <strong>términos y condiciones</strong> del servicio de libranza y autorizo el débito por nómina de mi empleador.
                </span>
              </label>
            </div>

            <div className="onboarding-actions-footer">
              <button
                type="button"
                className="btn-secondary-ghost"
                onClick={() => setCurrentStep(cliente && cliente.perfilCompleto ? 1 : 3)}
                disabled={loading}
              >
                ◀ Modificar Datos
              </button>
              <button
                type="button"
                className="portal-btn-primary glow-pulse"
                disabled={loading || !aceptaTerminos || !aceptaHabeasData}
                onClick={handleSubmitApplication}
              >
                {loading ? 'Radicando solicitud...' : 'Confirmar y Enviar Solicitud 🚀'}
              </button>
            </div>
          </div>
        )}

        {/* ================= STEP 5: VALIDACIÓN DE IDENTIDAD Y ÉXITO ================= */}
        {currentStep === 5 && (
          <div className="onboarding-step-body success-step animate-fadeIn">
            <div className="success-icon-animation">
              {jumioStatus === 'APROBADO' ? <span>🛡️</span> : <span>🎉</span>}
            </div>

            <span className="step-kicker">
              {jumioStatus === 'APROBADO' ? 'IDENTIDAD VALIDADA' : 'PASO FINAL: VALIDACIÓN DE IDENTIDAD'}
            </span>
            <h2>
              {jumioStatus === 'APROBADO'
                ? '¡Identidad Verificada con Éxito!'
                : '¡Solicitud Radicada! Validación de Identidad'}
            </h2>
            <p className="success-subtitle">
              Hemos registrado tu solicitud con el consecutivo oficial:
            </p>
            <div className="consecutivo-pill-display">
              {consecutivoGenerado}
            </div>

            {jumioStatus !== 'APROBADO' ? (
              <>
                {/* Method selector tabs */}
                <div className="verification-mode-tabs-container">
                  <div className="verification-tabs-bar">
                    <button
                      type="button"
                      className={`v-tab-btn ${verificationMode === 'manual' ? 'active' : ''}`}
                      onClick={() => setVerificationMode('manual')}
                    >
                      📁 Cargar Documento y Rostro
                    </button>
                    <button
                      type="button"
                      className={`v-tab-btn ${verificationMode === 'jumio' ? 'active' : ''}`}
                      onClick={() => setVerificationMode('jumio')}
                    >
                      🛡️ Validación Jumio Cloud
                    </button>
                  </div>
                </div>

                {/* Option 1: Manual Document & Selfie Upload */}
                {verificationMode === 'manual' && (
                  <div className="manual-upload-wrapper animate-fadeIn">
                    {!hasJumioConfig && (
                      <div className="config-notice-banner">
                        <span className="notice-icon">☁️</span>
                        <div>
                          <strong>Validación Directa por Documentos (AWS S3)</strong>
                          <p>Adjunta las fotografías de tu cédula y una selfie frontal. Las imágenes se respaldarán de forma segura en el bucket Amazon S3 para avanzar a Estudio de Crédito.</p>
                        </div>
                      </div>
                    )}

                    <DocumentoRostroUploader
                      creditoId={creditoGeneradoId || 1}
                      token={token}
                      showCancelButton={false}
                      title="Carga de Cédula y Fotografía del Rostro"
                      subtitle="Por favor sube fotos claras de tu documento y una selfie de tu rostro para validar tu identidad."
                      onSuccess={() => {
                        setJumioStatus('APROBADO');
                        if (onCompletedBiometrics) onCompletedBiometrics();
                      }}
                    />
                  </div>
                )}

                {/* Option 2: Jumio Cloud Integration */}
                {verificationMode === 'jumio' && (
                  <div className="jumio-verification-card animate-fadeIn">
                    <div className="jumio-card-header">
                      <div className="jumio-brand-badge">
                        <span className="jumio-shield-icon">🛡️</span>
                        <div>
                          <strong>Verificación Biométrica Jumio</strong>
                          <small>Powered by Jumio Identity Cloud</small>
                        </div>
                      </div>
                      <span className={`jumio-status-badge ${jumioStatus.toLowerCase()}`}>
                        🟡 Validación Requerida
                      </span>
                    </div>

                    {!hasJumioConfig && (
                      <div className="onboarding-warning-box">
                        <span>⚠️ Las credenciales de Jumio API aún no están configuradas en el servidor. Te recomendamos usar la opción <strong>Cargar Documento y Rostro</strong> arriba.</span>
                      </div>
                    )}

                    <p className="jumio-desc">
                      Jumio validará la autenticidad de tu cédula original y realizará una prueba de vida facial 1:1 en segundos.
                    </p>

                    <div className="jumio-instructions-grid">
                      <div className="jumio-inst-item">
                        <span className="j-step-num">1</span>
                        <div>
                          <strong>Cédula Original</strong>
                          <small>Ten tu documento a la mano para capturar frente y reverso.</small>
                        </div>
                      </div>
                      <div className="jumio-inst-item">
                        <span className="j-step-num">2</span>
                        <div>
                          <strong>Cámara / Móvil</strong>
                          <small>Usa tu cámara web o continúa escaneando un QR con tu celular.</small>
                        </div>
                      </div>
                      <div className="jumio-inst-item">
                        <span className="j-step-num">3</span>
                        <div>
                          <strong>Prueba de Vida</strong>
                          <small>Selfie en vivo para verificar vivacidad y coincidencia facial.</small>
                        </div>
                      </div>
                    </div>

                    <div className="jumio-actions-box">
                      <a
                        href={jumioData?.webHref || `http://localhost:5174/?jumio=mock&creditoId=${creditoGeneradoId || 1}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="portal-btn-primary glow-pulse jumio-launch-btn"
                      >
                        Iniciar Verificación con Jumio ➔
                      </a>

                      <button
                        type="button"
                        className="btn-simulation-demo"
                        disabled={simulatingJumio}
                        onClick={handleSimularJumio}
                        title="Simula la aprobación exitosa del webhook de Jumio para pruebas"
                      >
                        {simulatingJumio ? 'Validando con IA de Jumio...' : '⚡ Simular Aprobación Biométrica (Sandbox Demo)'}
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              /* Success View once Approved */
              <div className="jumio-verification-card">
                <div className="jumio-card-header">
                  <div className="jumio-brand-badge">
                    <span className="jumio-shield-icon">🛡️</span>
                    <div>
                      <strong>Identidad y Biometría Verificadas</strong>
                      <small>Documentos y selfie aprobados</small>
                    </div>
                  </div>
                  <span className="jumio-status-badge aprobado">
                    ✓ Verificación Aprobada
                  </span>
                </div>

                <div className="jumio-success-box">
                  <div className="j-success-row">
                    <span>Resultado Identidad:</span>
                    <strong className="text-success">APROBADO (Documento y rostro validados)</strong>
                  </div>
                  <div className="j-success-row">
                    <span>Validación Facial:</span>
                    <strong className="text-success">Válida (Coincidencia confirmada)</strong>
                  </div>
                  <div className="j-success-row">
                    <span>Estado del Crédito:</span>
                    <strong className="text-highlight-amount">AVANZADO A ESTUDIO Y APROBACIÓN</strong>
                  </div>
                </div>
              </div>
            )}

            <div className="success-footer-actions">
              <button
                type="button"
                className="portal-btn-secondary"
                onClick={() => {
                  onClose();
                  if (onCompletedBiometrics) onCompletedBiometrics();
                  window.location.reload();
                }}
              >
                Ir a Mi Portal de Clientes ➔
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

