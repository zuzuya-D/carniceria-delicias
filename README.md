# Carnicería "Delicias" - Sistema Web de Gestión

Sistema de información para los dos locales de la Carnicería "Delicias" (Andahuaylas).

- **Frontend:** HTML/JS estático en `client/public`
- **API:** Node.js + Express en `backend/` (en Vercel corre como función desde `api/index.js`)
- **Base de datos:** PostgreSQL en Supabase (esquema en `database/init/01-schema.sql`, datos iniciales en `database/seeds/02-seed.sql`)

## Desplegar en Vercel (conectado a GitHub y a Supabase)
1. https://vercel.com/new > **Import Git Repository** > elegir `zuzuya-D/carniceria-delicias`. Deja el *Framework Preset* en **Other**; el resto lo toma `vercel.json`.
2. Antes de pulsar **Deploy**, abre *Environment Variables* y crea:
   - `DATABASE_URL`: cadena **Transaction pooler** de Supabase (Conectar > Transaction pooler, puerto 6543) con tu contraseña de base de datos, sin corchetes.
   - `JWT_SECRET`: un texto largo y propio (cualquier cadena aleatoria de 32+ caracteres).
3. **Deploy**. La web y la API quedan en el mismo dominio (`/api/...`), sin CORS ni URLs que configurar.
4. Prueba `https://TU-SITIO.vercel.app/api/health` y entra a `/login.html` con `admin` / `admin123` (cámbiala).

Cada push a `main` redespliega automáticamente.

## Ejecutar en local
```bash
npm install
# crear .env en la raíz con DATABASE_URL y JWT_SECRET (ver .env.example)
npm start                       # API en http://localhost:4000/api/health
```
Abrir `client/public/login.html` con Live Server (en localhost la web usa la API del puerto 4000).

Con Docker: `docker compose up api client` (usa la base de Supabase) o `docker compose --profile local up` (con PostgreSQL local).

> Nunca subas `.env` al repositorio.
