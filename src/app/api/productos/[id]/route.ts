import { leerJson, manejar } from '@/lib/server/http';
import { actualizarPrecios, eliminarProducto } from '@/lib/server/servicio';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };
export async function PATCH(req: Request, { params }: Ctx) {
  const b = await leerJson(req); const { id } = await params;
  return manejar((db, ses) => actualizarPrecios(db, ses, Number(id), Number(b.precio_mayor_kg), Number(b.precio_menor_kg)));
}
export async function DELETE(_: Request, { params }: Ctx) { const { id } = await params; return manejar((db, ses) => eliminarProducto(db, ses, Number(id))); }
