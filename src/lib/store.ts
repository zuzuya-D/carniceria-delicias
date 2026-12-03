'use client';
// Estado compartido del navegador: una copia de lo que hay en Supabase. Se carga desde /api y se
// vuelve a pedir después de cada cambio, así todas las pantallas ven los mismos datos.
import { useSyncExternalStore } from 'react';
import { api, type DatosPanel, type DatosPublicos, type SesionApi } from './api';

export interface Config { ventaOnline: boolean; delivery: boolean; yape: boolean; efectivo: boolean; tiempoMax: number }
export const CONFIG_INICIAL: Config = { ventaOnline: true, delivery: true, yape: true, efectivo: true, tiempoMax: 45 };

export interface Estado extends DatosPanel {
  publicoListo: boolean; panelListo: boolean; sesionLista: boolean; sesion: SesionApi | null;
  productos: DatosPublicos['productos']; fotos: DatosPublicos['fotos']; stock: DatosPublicos['stock']; config: Config; errorCarga: string;
}
const INICIAL: Estado = {
  publicoListo: false, panelListo: false, sesionLista: false, sesion: null, errorCarga: '',
  productos: [], fotos: {}, stock: [], config: CONFIG_INICIAL,
  ventas: [], detalles: [], trabajadores: [], pedidos: [], compras: [], camal: [],
};

let estado: Estado = INICIAL;
const oyentes = new Set<() => void>();
export const parchar = (p: Partial<Estado> | ((e: Estado) => Partial<Estado>)) => {
  estado = { ...estado, ...(typeof p === 'function' ? p(estado) : p) };
  oyentes.forEach((f) => f());
};
export const useStore = () => useSyncExternalStore((f) => { oyentes.add(f); return () => { oyentes.delete(f); }; }, () => estado, () => INICIAL);
export const leerEstado = () => estado;

let enCursoPublico: Promise<void> | null = null;
export const cargarPublico = () => (enCursoPublico ??= api.publico()
  .then((d) => parchar({ productos: d.productos, fotos: d.fotos, stock: d.stock, config: d.config, publicoListo: true, errorCarga: '' }))
  .catch((e: Error) => parchar({ errorCarga: e.message, publicoListo: true }))
  .finally(() => { enCursoPublico = null; }));

let enCursoPanel: Promise<void> | null = null;
export const cargarPanel = () => (enCursoPanel ??= api.panel()
  .then((d) => parchar({ ...d, panelListo: true, errorCarga: '' }))
  .catch((e: Error & { status?: number }) => { if (e.status === 401) parchar({ panelListo: false }); else parchar({ errorCarga: e.message }); })
  .finally(() => { enCursoPanel = null; }));

/** Vuelve a pedir lo público y, si hay sesión de personal, también el panel. */
export const refrescar = async () => {
  await Promise.all([cargarPublico(), estado.sesion?.tipo === 'trabajador' ? cargarPanel() : Promise.resolve()]);
};
