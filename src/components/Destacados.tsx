'use client';
import { useProductos } from '@/lib/hooks';
import { ProductoCard } from './ProductoCard';

/** Primeros 4 productos del catálogo (con los precios y fotos actualizados desde el panel). */
export function Destacados() {
  const { productos } = useProductos();
  return <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{productos.slice(0, 4).map((p) => <ProductoCard key={p.id_producto} p={p} />)}</div>;
}
