// Sesión: JWT firmado (jose) en cookie httpOnly. Lo verifican las rutas /api y el middleware.
import { SignJWT, jwtVerify } from 'jose';

export const COOKIE_TOKEN = 'delicias_token';
export const HORAS = 12;
export type RolSesion = 'administrador' | 'vendedor' | 'operario' | 'cliente';
export interface Claims { sub: string; rol: RolSesion; id_local?: number }

const clave = () => {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 16) throw new Error('Falta JWT_SECRET (mínimo 16 caracteres)');
  return new TextEncoder().encode(s);
};

export const firmar = (c: Claims) =>
  new SignJWT({ rol: c.rol, id_local: c.id_local }).setProtectedHeader({ alg: 'HS256' }).setSubject(c.sub)
    .setIssuedAt().setExpirationTime(`${HORAS}h`).sign(clave());

export async function verificar(token: string | undefined): Promise<Claims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, clave());
    return { sub: String(payload.sub), rol: payload.rol as RolSesion, id_local: payload.id_local as number | undefined };
  } catch { return null; }
}

export const opcionesCookie = (borrar = false) => ({
  httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/', maxAge: borrar ? 0 : HORAS * 3600,
});
