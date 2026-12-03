// Constantes de la aplicación. Los datos reales viven en Supabase (se leen por /api).
import type { Local } from './types';

/** Fecha de hoy (hora de Perú) como AAAA-MM-DD. */
export const HOY = new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);

// Los 2 locales de la carnicería (misma información que la tabla local de Supabase)
export const locales: Local[] = [
  { id_local: 1, nombre_local: 'Local 1 - Sede Central', direccion: 'Av. Pedro Reyes 450, Andahuaylas' },
  { id_local: 2, nombre_local: 'Local 2 - Mercado Modelo', direccion: 'Jr. Ayacucho 215 (interior Mercado Modelo), Andahuaylas' },
];

// Categorías del Libro Maestro (Excel); el administrador puede crear otras al agregar un producto
export const CATEGORIAS = ['Cortes de carne', 'Vísceras y derivados', 'Productos preparados'] as const;
export const STOCK_BAJO_KG = 15;
