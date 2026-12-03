import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE_ROL, MODULOS, PERMISOS, RUTA_INICIO, type Modulo } from '@/lib/permissions';
import type { Rol } from '@/lib/types';

// Bloquea los paneles en el servidor, antes de mostrar la página.
// Sin sesión de personal → /login. Con un rol sin permiso → su panel de inicio.
// NOTA: en modo demostración la cookie la escribe el navegador (providers.tsx);
// con el backend será un JWT en cookie httpOnly verificado aquí.
const ROLES: Rol[] = ['administrador', 'vendedor', 'operario'];

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const rol = req.cookies.get(COOKIE_ROL)?.value as Rol | undefined;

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
