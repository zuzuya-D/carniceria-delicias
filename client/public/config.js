// URL de la API: en local (localhost) apunta al puerto 4000; en Vercel la API está en el mismo dominio (/api/...).
window.API_URL = (['localhost', '127.0.0.1'].includes(location.hostname)) ? 'http://localhost:4000' : '';
