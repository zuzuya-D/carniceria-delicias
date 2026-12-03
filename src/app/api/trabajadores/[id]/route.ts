import { leerJson, manejar } from '@/lib/server/http';
import { accionTrabajador } from '@/lib/server/servicio';

export const dynamic = 'force-dynamic';
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const b = await leerJson(req); const { id } = await params;
  return manejar((db, ses) => accionTrabajador(db, ses, id, b as never));
}
