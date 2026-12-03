import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getDb, type Db } from './db';
import { ErrorApi } from './servicio';
import { COOKIE_TOKEN, opcionesCookie, verificar, firmar, type Claims } from './sesion';

export const dynamic = 'force-dynamic';

export async function sesionDe(): Promise<Claims | null> {
  return verificar((await cookies()).get(COOKIE_TOKEN)?.value);
}

/** Ejecuta la lógica y convierte los ErrorApi en respuestas JSON { mensaje }. */
export async function manejar(fn: (db: Db, ses: Claims | null) => Promise<unknown>, estado = 200) {
  try {
    const r = await fn(getDb(), await sesionDe());
    return r === undefined ? new NextResponse(null, { status: 204 }) : NextResponse.json(r, { status: estado, headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    if (e instanceof ErrorApi) return NextResponse.json({ mensaje: e.message }, { status: e.status });
    console.error('[api]', e);
    return NextResponse.json({ mensaje: 'Error del servidor. Intenta de nuevo en unos segundos.' }, { status: 500 });
  }
}

export const leerJson = async (req: Request): Promise<Record<string, unknown>> => {
  try { return (await req.json()) as Record<string, unknown>; } catch { throw new ErrorApi(400, 'Solicitud no válida.'); }
};

/** Respuesta que además fija (o borra) la cookie de sesión. */
export async function conCookie(cuerpo: unknown, claims: Claims | null, estado = 200) {
  const res = NextResponse.json(cuerpo, { status: estado, headers: { 'Cache-Control': 'no-store' } });
  if (claims) res.cookies.set(COOKIE_TOKEN, await firmar(claims), opcionesCookie());
  else res.cookies.set(COOKIE_TOKEN, '', opcionesCookie(true));
  return res;
}
