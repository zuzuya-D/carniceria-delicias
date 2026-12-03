import { leerJson, manejar } from '@/lib/server/http';
import { crearPedido } from '@/lib/server/servicio';

export const dynamic = 'force-dynamic';
export async function POST(req: Request) { const b = await leerJson(req); return manejar((db, ses) => crearPedido(db, ses, b as never), 201); }
