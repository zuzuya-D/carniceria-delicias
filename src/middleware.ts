import { NextResponse, type NextRequest } from 'next/server';
import { MODULOS, PERMISOS, RUTA_INICIO, type Modulo } from '@/lib/permissions';
import { COOKIE_TOKEN, verificar } from '@/lib/server/sesion';
import type { Rol } from '@/lib/types';

// Bloquea los paneles en el servidor, antes de mostrar la página.
// Sin sesión de personal válida → /login. Con un rol sin permiso → su panel de inicio.
// La cookie es un JWT firmado (httpOnly): no se puede falsificar desde el navegador.
// Además, cada ruta /api vuelve a comprobar el permiso por su cuenta.
const ROLES: Rol[] = ['administrador', 'vendedor', 'operario'];

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const claims = await verificar(req.cookies.get(COOKIE_TOKEN)?.value).catch(() => null);
  const rol = claims?.rol as Rol | undefined;

  if (!rol || !ROLES.includes(rol)) {
    const url = new URL('/login', req.url);
    url.searchParams.set('next', pathname + search);
    return NextResponse.redirect(url);
  }

  if (pathname.startsWith('/admin')) {
    const seg = pathname.split('/')[2];
    const modulo = (seg ?? 'panel') as Modulo;
    if (!MODULOS.includes(modulo) || !PERMISOS[rol].includes(modulo)) {
      return NextResponse.redirect(new URL(RUTA_INICIO[rol], req.url));
    }
  }
  return NextResponse.next();
}

export const config = { matcher: ['/admin', '/admin/:path*', '/operario', '/operario/:path*'] };
