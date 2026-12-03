import { leerJson, manejar } from '@/lib/server/http';
import { crearProducto } from '@/lib/server/servicio';

export const dynamic = 'force-dynamic';
export async function POST(req: Request) { const b = await leerJson(req); return manejar((db, ses) => crearProducto(db, ses, b as never), 201); }
