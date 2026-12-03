import { manejar } from '@/lib/server/http';
import { avanzarPedido } from '@/lib/server/servicio';

export const dynamic = 'force-dynamic';
export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) { const { id } = await params; return manejar((db, ses) => avanzarPedido(db, ses, id)); }
