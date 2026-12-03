import { NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { leerFoto } from '@/lib/server/servicio';

export const dynamic = 'force-dynamic';
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const f = await leerFoto(getDb(), Number(id)).catch(() => null);
  if (!f) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(f.bytes), { headers: { 'Content-Type': f.tipo, 'Cache-Control': 'public, max-age=31536000, immutable' } });
}
