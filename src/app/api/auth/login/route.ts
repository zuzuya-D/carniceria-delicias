import { NextResponse } from 'next/server';
import { RUTA_INICIO } from '@/lib/permissions';
import { getDb } from '@/lib/server/db';
import { conCookie, leerJson } from '@/lib/server/http';
import { ErrorApi, login } from '@/lib/server/servicio';

export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  try {
    const b = await leerJson(req);
    const r = await login(getDb(), String(b.identificador ?? ''), String(b.clave ?? ''));
    const ruta = r.sesion.tipo === 'trabajador' ? RUTA_INICIO[r.sesion.trabajador.rol] : '/';
    return conCookie({ sesion: r.sesion, ruta }, r.claims);
  } catch (e) {
    if (e instanceof ErrorApi) return NextResponse.json({ mensaje: e.message }, { status: e.status });
    console.error('[api/login]', e);
    return NextResponse.json({ mensaje: 'Error del servidor. Intenta de nuevo.' }, { status: 500 });
  }
}
