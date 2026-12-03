import { manejar } from '@/lib/server/http';
import { publico } from '@/lib/server/servicio';

export const dynamic = 'force-dynamic';
export const GET = () => manejar((db) => publico(db));
