import React, { useEffect, useState } from 'react';

export type Branding = {
  nombreComercial: string;
  colorPrimario: string;
  colorAcento: string;
  logoUrl: string | null;
  /** Login screens */
  bannerUrl: string | null;
  /** Header inside the app; without it the login banner is used */
  bannerInternoUrl: string | null;
  urlPortal: string | null;
  /** Login of companies and sellers */
  urlAdmin: string | null;
  correoSoporte: string | null;
  licenciaVigente: boolean;
};

const API_URL = import.meta.env.VITE_API_URL || '';
/** The software's own name and icon: fixed. Each client company configures its name, logo and colors on top. */
export const SOFTWARE = { nombre: 'NOMIA', lema: 'Gestión integral de créditos', icono: '/nomia/nomia-app-icon.svg' } as const;

export const DEFAULT_BRANDING: Branding = {
  nombreComercial: SOFTWARE.nombre,
  colorPrimario: '#12284D',
  colorAcento: '#0FB37E',
  logoUrl: null,
  bannerUrl: null,
  bannerInternoUrl: null,
  urlPortal: null,
  urlAdmin: null,
  correoSoporte: null,
  licenciaVigente: true
};

let cache: Branding | null = null;
const listeners = new Set<(b: Branding) => void>();

export async function refreshBranding() {
  try {
    const response = await fetch(`${API_URL}/api/v1/plataforma/branding`);
    if (!response.ok) throw new Error(String(response.status));
    cache = { ...DEFAULT_BRANDING, ...(await response.json()) };
  } catch {
    cache ??= DEFAULT_BRANDING; // API down: keep the default brand, never block the UI
  }
  listeners.forEach((fn) => fn(cache!));
  return cache!;
}

/** Brand configured by the Super Admin (name, logo, colors). Shared by every component. */
export function useBranding() {
  const [branding, setBranding] = useState<Branding>(cache ?? DEFAULT_BRANDING);
  useEffect(() => {
    listeners.add(setBranding);
    if (!cache) void refreshBranding();
    return () => { listeners.delete(setBranding); };
  }, []);
  useEffect(() => {
    document.title = branding.nombreComercial === SOFTWARE.nombre ? `${SOFTWARE.nombre} · ${SOFTWARE.lema}` : `${branding.nombreComercial} · ${SOFTWARE.nombre}`;
  }, [branding.nombreComercial]);
  return branding;
}

export const logoSrc = (b: Branding) => (b.logoUrl ? `${API_URL}${b.logoUrl}` : null);

export const iniciales = (nombre: string) => {
  const parts = nombre.replace(/[^\p{L}\p{N}& ]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'CA';
  return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[1][0]).toUpperCase();
};

/** Mixes a #rrggbb color with black (amount < 0) or white (amount > 0). */
export function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(amount < 0 ? c * (1 + amount) : c + (255 - c) * amount);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(mix);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

const canales = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const rgb = (hex: string) => canales(hex).join(', ');

/** Lightens a brand color until it reaches a minimum luminance (0-1), so it can be seen on a dark background. */
export function aclarar(hex: string, minimo: number) {
  const luminancia = (c: string) => canales(c).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  let color = hex;
  for (let a = 0.05; a < 1 && luminancia(color) < minimo; a += 0.05) color = shade(hex, a);
  return color;
}

/** The company's banner behind the home page: soft veil, so the logo in it stays visible. */
export function heroStyle(b: Branding): React.CSSProperties | undefined {
  if (!b.bannerUrl) return undefined;
  const oscuro = shade(b.colorPrimario, -0.75);
  return { background: `linear-gradient(${oscuro}40, ${oscuro}40 80%, ${oscuro}), url("${API_URL}${b.bannerUrl}") center / cover no-repeat ${oscuro}` };
}

/** The company's banner under a veil of its main color (white text goes on top). Undefined without banner: keep the default look. */
export function bannerStyle(b: Branding, url = b.bannerUrl): React.CSSProperties | undefined {
  if (!url) return undefined;
  const oscuro = shade(b.colorPrimario, -0.55);
  return { background: `linear-gradient(100deg, ${oscuro}f2 20%, ${shade(b.colorPrimario, -0.3)}99), url("${API_URL}${url}") center / cover no-repeat ${oscuro}` };
}

/** The client company's logo when configured, otherwise the NOMIA icon. */
export const BrandMark: React.FC<{ branding: Branding; className: string; imgClassName?: string }> = ({ branding, imgClassName }) =>
  React.createElement('img', { src: logoSrc(branding) ?? SOFTWARE.icono, alt: branding.nombreComercial, className: imgClassName ?? 'brand-logo-img' });
