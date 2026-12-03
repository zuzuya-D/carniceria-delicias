import { leerJson, manejar } from '@/lib/server/http';
import { ponerFoto } from '@/lib/server/servicio';

export const dynamic = 'force-dynamic';
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const b = await leerJson(req); const { id } = await params;
  return manejar((db, ses) => ponerFoto(db, ses, Number(id), typeof b.foto === 'string' ? b.foto : null));
}
