import { manejar } from '@/lib/server/http';
import { panel } from '@/lib/server/servicio';

export const dynamic = 'force-dynamic';
export const GET = () => manejar((db, ses) => panel(db, ses));
