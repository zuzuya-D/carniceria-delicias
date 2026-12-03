import { manejar } from '@/lib/server/http';
import { sesionActual } from '@/lib/server/servicio';

export const dynamic = 'force-dynamic';
export const GET = () => manejar(async (db, ses) => ({ sesion: await sesionActual(db, ses) }));
