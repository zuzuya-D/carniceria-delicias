'use client';
import { PERIODOS, type Periodo } from '@/lib/stats';
import { Icono } from './Icono';

/** Selector Semanal / Mensual / Anual (grupo de botones accesible). */
export function SelectorPeriodo({ valor, onChange }: { valor: Periodo; onChange: (p: Periodo) => void }) {
  return (
    <div role="group" aria-label="Período" className="inline-flex rounded-lg border border-ink-line bg-ink-3 p-1">
      {PERIODOS.map((p) => (
        <button key={p.id} type="button" aria-pressed={valor === p.id} title={p.detalle} onClick={() => onChange(p.id)}
          className={`rounded-md px-3 py-1.5 text-sm font-medium ${valor === p.id ? 'bg-brand text-white' : 'text-neutral-300 hover:bg-ink-line'}`}>
          {p.texto}
        </button>
      ))}
    </div>
  );
}

/** Botón verde para descargar en Excel. */
export function BotonExcel({ onClick, texto = 'Descargar Excel', disabled }: { onClick: () => void; texto?: string; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
      <Icono nombre="descargar" className="h-4 w-4" />{texto}
    </button>
  );
}
