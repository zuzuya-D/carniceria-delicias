# Carnicería "Delicias" - Sistema Web de Gestión

Sistema de información para los dos locales de la Carnicería "Delicias" (Andahuaylas).

- **Frontend:** HTML/JS estático en `client/public` (Netlify)
- **API:** Node.js + Express en `api` (Render)
- **Base de datos:** PostgreSQL en Supabase (esquema en `database/init/01-schema.sql`)

## Módulos
Compras de ganado y camal, inventario por local, punto de venta (Yape / efectivo) y panel de administración (empleados y productos).

## Ejecutar en local (sin Docker)
```bash
cd api && npm install
copy ..\.env.example .env      # completar DATABASE_URL y JWT_SECRET
npm start                      # http://localhost:4000/api/health
```
Abrir `client/public/login.html` con Live Server. Usuario inicial: `admin` / `admin123` (cámbiala).

## Ejecutar con Docker
```bash
docker compose up api client                 # usa la base de Supabase (DATABASE_URL en .env)
docker compose --profile local up            # con una base PostgreSQL local
```

## Desplegar desde GitHub (cada push a `main` redespliega)
1. **API en Render:** New > Blueprint > elegir este repo (usa `render.yaml`). Completar `DATABASE_URL` (Session pooler de Supabase) y `CORS_ORIGIN` (URL de Netlify, sin `/` final). Anotar la URL, ej. `https://delicias-api.onrender.com`.
2. **Frontend en Netlify:** Add new site > Import from Git > este repo (usa `netlify.toml`). En *Site configuration > Environment variables* crear `API_URL` con la URL de Render. Volver a desplegar.
3. Probar `https://TU-API.onrender.com/api/health` y entrar al login con `admin`.

GitHub Actions (`.github/workflows/ci.yml`) valida la API en cada push.

> Nunca subas `.env` al repositorio. En Render el plan gratuito "duerme" la API tras inactividad; la primera petición puede tardar ~1 minuto.
