'use client';
import { useProductos } from '@/lib/hooks';
import type { Producto } from '@/lib/types';

const TONOS: Record<string, string> = {
  'Cortes de carne': 'from-red-700 to-red-900', 'Vísceras y derivados': 'from-fuchsia-800 to-red-900', 'Productos preparados': 'from-amber-600 to-red-800',
  Vacuno: 'from-red-700 to-red-900', Molidos: 'from-rose-600 to-red-800', Embutidos: 'from-orange-500 to-red-700',
  Menudencia: 'from-fuchsia-800 to-red-900', Preparados: 'from-amber-600 to-red-800',
};
/** Imagen del producto (decorativa: el nombre va al lado). Sin foto subida se muestra un bloque de color. */
export function ProductoTile({ p, className = 'h-40', etiqueta = true }: { p: Producto; className?: string; etiqueta?: boolean }) {
  const { fotos } = useProductos();
  const foto = fotos[p.id_producto];
  return (
    <div className={`relative overflow-hidden rounded-t-xl bg-gradient-to-br ${TONOS[p.categoria] ?? TONOS.Vacuno} ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {foto && <img src={foto} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      {etiqueta && <span className="absolute bottom-2 left-3 rounded bg-black/50 px-2 py-0.5 text-xs font-medium text-white">{p.categoria}</span>}
    </div>
  );
}
