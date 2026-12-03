import { leerJson, manejar } from '@/lib/server/http';
import { moverStock } from '@/lib/server/servicio';

export const dynamic = 'force-dynamic';
export async function PATCH(req: Request) { const b = await leerJson(req); return manejar((db, ses) => moverStock(db, ses, Number(b.id_local), b.cambios as never)); }
