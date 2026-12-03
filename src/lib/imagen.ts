// Reduce una foto subida desde el panel antes de guardarla (modo demostración: localStorage tiene ~5 MB).
// Con el backend se subirá el archivo a Supabase Storage y en la tabla solo se guardará su URL.
export const TIPOS_IMAGEN = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_MB = 8;

export async function comprimirImagen(archivo: File, lado = 640, calidad = 0.78): Promise<string> {
  if (!TIPOS_IMAGEN.includes(archivo.type)) throw new Error('Formato no válido. Usa una imagen JPG, PNG o WEBP.');
  if (archivo.size > MAX_MB * 1024 * 1024) throw new Error(`La imagen pesa más de ${MAX_MB} MB. Elige una más liviana.`);
  const url = URL.createObjectURL(archivo);
  try {
    const img = await new Promise<HTMLImageElement>((ok, mal) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => mal(new Error('No se pudo leer la imagen. Prueba con otro archivo.'));
      i.src = url;
    });
    const escala = Math.min(1, lado / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * escala);
    canvas.height = Math.round(img.height * escala);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Tu navegador no permite procesar imágenes.');
    ctx.fillStyle = '#fff'; // fondo blanco para PNG transparentes
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', calidad);
  } finally {
    URL.revokeObjectURL(url);
  }
}
