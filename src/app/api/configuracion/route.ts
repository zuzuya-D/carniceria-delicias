import { leerJson, manejar } from '@/lib/server/http';
import { guardarConfig } from '@/lib/server/servicio';

export const dynamic = 'force-dynamic';
export async function PUT(req: Request) { const b = await leerJson(req); return manejar((db, ses) => guardarConfig(db, ses, b as never)); }
