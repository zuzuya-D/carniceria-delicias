'use client';
import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PanelAuth, type VistaAuth } from '@/components/AuthForms';
import { useAuth } from '@/lib/providers';

const RUTA_PANEL = /^\/(admin|operario)(\/|$)/;

// Página de acceso. La usan los paneles (/admin, /operario) cuando no hay sesión de personal:
// el middleware redirige aquí con ?next=<ruta>. En la tienda, el mismo formulario es una ventana emergente.
function Contenido() {
  const router = useRouter();
  const sp = useSearchParams();
  const next = sp.get('next');
  const { sesion, salir } = useAuth();
  const [vista, setVista] = useState<VistaAuth>(sp.get('vista') === 'registro' ? 'registro' : 'login');
  const interna = !!next && next.startsWith('/') && !next.startsWith('//');
  const vieneDelPanel = interna && RUTA_PANEL.test(next!);

  const onExito = (ruta: string, esCliente: boolean) => {
    // Un cliente nunca vuelve a rutas del panel
    router.push(interna && !(esCliente && vieneDelPanel) ? next! : ruta);
  };

  return (
    <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
      {vieneDelPanel && (
        <div role="alert" className="mb-5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          {sesion?.tipo === 'cliente' ? (
            <>Tu cuenta de cliente (<b>{sesion.cliente.nombre}</b>) no tiene acceso al panel del personal.{' '}
              <button type="button" className="font-semibold underline" onClick={salir}>Cerrar sesión</button> e ingresa con tu usuario de trabajador.</>
          ) : (
            <>Para entrar al <b>{next!.startsWith('/operario') ? 'Panel Operativo' : 'Panel de Administración'}</b> primero inicia sesión con tu cuenta de personal.
              {' '}Si eres cliente, puedes crear tu cuenta para hacer pedidos.</>
          )}
        </div>
      )}
      <PanelAuth key={vista} vista={vista} setVista={setVista} onExito={onExito} tituloId="titulo-auth" />
      <p className="mt-4 text-center text-sm">
        <Link className="font-semibold text-brand underline" href="/">← Volver a la tienda</Link>
      </p>
    </div>
  );
}

export default function Login() {
  return (
    <main className="grid min-h-screen place-items-center bg-gradient-to-br from-red-950 via-neutral-900 to-red-900 p-4">
      <Suspense fallback={null}><Contenido /></Suspense>
    </main>
  );
}
