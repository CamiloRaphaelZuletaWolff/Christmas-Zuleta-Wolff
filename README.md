# Carta de Navidad · Intercambio de regalos

Página familiar (móvil primero) para que cada persona escriba su nombre, su apodo y 3 deseos,
con fotos y enlaces opcionales. El panel de administración está en `/admin`.

- **Frontend:** Vite + React 19 + TypeScript. La escena 3D usa three.js con React Three Fiber,
  se carga aparte y tiene una ilustración de respaldo.
- **Backend:** Supabase (tabla `cartas` y bucket público `fotos`).
- Sin las claves de Supabase, la app funciona en **modo de prueba**: guarda solo en el navegador.

## 1. Supabase (una sola vez)

1. Crea un proyecto en https://supabase.com.
2. Ve a **SQL Editor → New query**, pega todo el archivo [`supabase/setup.sql`](supabase/setup.sql) y dale **Run**.
   Crea la tabla, el bucket de fotos y los permisos.
3. Copia estos dos valores:
   - **Project URL**: *Project Settings → Data API* (o el botón **Connect**). Se ve así: `https://abcd1234.supabase.co`.
   - **Publishable key**: *Project Settings → API Keys*. Empieza por `sb_publishable_…`.
     Si tu proyecto solo muestra la llave antigua **anon public**, sirve igual.

   ⚠️ **No uses** la `service_role` ni la `sb_secret_…`: esas no van en una página web.

## 2. Local

```bash
cp .env.example .env.local   # y pega tus valores
npm install
npm run dev                  # http://localhost:5173  ·  panel: /admin
```

## 3. Vercel

1. Sube la carpeta a GitHub e impórtala en Vercel. Detecta Vite solo: build `npm run build`, salida `dist`.
2. En **Settings → Environment Variables** agrega:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `VITE_ADMIN_PASSWORD`: la contraseña del panel. Si no la pones, es `navidad2026`.
3. Haz deploy. `vercel.json` ya redirige `/admin` a la app.

## QA visual

```bash
npm run build && npx vite preview
node scripts/shoot-phones.mjs shots http://localhost:4173/   # iPhone SE/13/15 Max + Android en WebKit
W=240 H=430 node scripts/contact-sheet.mjs shots sheet.jpg 4
```
