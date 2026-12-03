import { NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { conCookie, leerJson } from '@/lib/server/http';
import { ErrorApi, registro } from '@/lib/server/servicio';

export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  try {
    const r = await registro(getDb(), (await leerJson(req)) as never);
    return conCookie({ sesion: r.sesion, ruta: '/' }, r.claims, 201);
  } catch (e) {
    if (e instanceof ErrorApi) return NextResponse.json({ mensaje: e.message }, { status: e.status });
    console.error('[api/registro]', e);
    return NextResponse.json({ mensaje: 'Error del servidor. Intenta de nuevo.' }, { status: 500 });
  }
}
