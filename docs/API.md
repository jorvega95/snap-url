# Snap — Documentación

Snap es un acortador de URLs con interfaz web. El backend es una API REST en Express + TypeScript con SQLite. El frontend es una SPA en React + Vite.

---

## Cómo correr el proyecto

### Requisitos previos

- Node.js 20 o superior
- npm

### Instalación

```bash
# 1. Instalar dependencias del backend (desde la raíz del proyecto)
npm install

# 2. Instalar dependencias del frontend
cd client && npm install
```

### Desarrollo

El proyecto requiere dos procesos corriendo en paralelo: el servidor Express y el servidor de desarrollo de Vite.

**Terminal 1 — Backend (puerto 3000)**

```bash
npm run dev
```

**Terminal 2 — Frontend (puerto 5173)**

```bash
cd client && npm run dev
```

Abrir `http://localhost:5173` en el navegador. Las llamadas a `/auth/*`, `/urls/*` y `/dashboard` se proxean automáticamente al servidor Express.

### Tests

Los tests son sólo del backend (Vitest + Supertest). Utilizan una base de datos SQLite en memoria, por lo que no afectan los datos de desarrollo.

```bash
npm test
```

### Build de producción

```bash
# 1. Compilar el TypeScript del backend
npm run build

# 2. Compilar el frontend de React
cd client && npm run build

# 3. Iniciar el servidor (sirve la API y el frontend desde client/dist/)
npm start
```

En producción el servidor Express sirve los archivos estáticos del frontend desde `client/dist/`. Ambos corren en el mismo puerto.

### Variables de entorno

| Variable     | Por defecto  | Descripción                                              |
|--------------|--------------|----------------------------------------------------------|
| `JWT_SECRET` | `dev-secret` | Secreto para firmar los JWT. **Cambiar en producción.**  |
| `PORT`       | `3000`       | Puerto en el que escucha el servidor.                    |

Ejemplo:

```bash
JWT_SECRET=mi-secreto-seguro PORT=8080 npm start
```

---

## Estructura del proyecto

```
proyecto_1/
├── src/                        # Backend (Express + TypeScript)
│   ├── index.ts                # Punto de entrada, arranca el servidor
│   ├── app.ts                  # Configura Express y registra los routers
│   ├── shared/
│   │   ├── db.ts               # Conexión SQLite y migración de esquema
│   │   ├── errors.ts           # HttpError, NotFoundError
│   │   └── middleware.ts       # requireAuth, asyncHandler, errorHandler
│   └── modules/
│       ├── auth/               # Registro, login y JWT
│       ├── health/             # GET /health
│       └── urls/               # URLs cortas, clicks y dashboard
├── client/                     # Frontend (React + Vite)
│   └── src/
│       ├── api/                # Funciones fetch hacia la API
│       ├── context/            # AuthContext (sesión JWT)
│       ├── components/         # StatCard, UrlForm, UrlList, ProtectedRoute
│       ├── pages/              # LoginPage, RegisterPage, DashboardPage
│       └── types/              # Interfaces TypeScript compartidas
├── docs/
│   └── API.md                  # Este archivo
└── snap.db                     # Base de datos SQLite (creada al primer arranque)
```

---

## Referencia de la API

URL base: `http://localhost:3000`

Los endpoints autenticados requieren un token Bearer en el header `Authorization`:

```
Authorization: Bearer <token>
```

Los tokens tienen una validez de **24 horas**. Los endpoints de autenticación tienen un límite de **10 peticiones por IP cada 15 minutos**.

Todas las respuestas de error tienen el formato:

```json
{ "error": "<mensaje descriptivo>" }
```

---

## Auth

### POST /auth/register

Registra un nuevo usuario.

**Body**

| Campo      | Tipo   | Requerido | Notas                    |
|------------|--------|-----------|--------------------------|
| `email`    | string | sí        | Debe ser un email válido |
| `password` | string | sí        | Mínimo 6 caracteres      |
| `name`     | string | sí        | No puede estar vacío     |

**Respuestas**

| Status | Descripción                                    |
|--------|------------------------------------------------|
| 201    | Usuario creado — devuelve `{ token, user }`    |
| 409    | El email ya está registrado                    |
| 422    | Error de validación                            |
| 429    | Demasiados intentos — esperar 15 minutos       |

**Ejemplo**

```json
POST /auth/register
{
  "email": "alice@example.com",
  "password": "secret123",
  "name": "Alice"
}

→ 201
{
  "token": "eyJ...",
  "user": { "id": 1, "email": "alice@example.com", "name": "Alice" }
}
```

---

### POST /auth/login

Autentica a un usuario existente.

**Body**

| Campo      | Tipo   | Requerido |
|------------|--------|-----------|
| `email`    | string | sí        |
| `password` | string | sí        |

**Respuestas**

| Status | Descripción                                    |
|--------|------------------------------------------------|
| 200    | Login exitoso — devuelve `{ token, user }`     |
| 401    | Credenciales inválidas                         |
| 422    | Error de validación                            |
| 429    | Demasiados intentos — esperar 15 minutos       |

---

## URLs

### POST /urls

Crea una nueva URL corta. Requiere autenticación.

**Body**

| Campo   | Tipo   | Requerido | Notas                                                      |
|---------|--------|-----------|------------------------------------------------------------|
| `url`   | string | sí        | Debe ser una URL válida                                    |
| `alias` | string | no        | Código personalizado. Letras, números y guiones. 3–20 chars. No puede ser una palabra reservada (`health`, `urls`, `dashboard`, `login`, `register`, `auth`). |

Si no se provee `alias`, se genera un código aleatorio de 6 caracteres.

**Respuestas**

| Status | Descripción                          |
|--------|--------------------------------------|
| 201    | URL creada — devuelve el registro    |
| 401    | Token ausente o inválido             |
| 409    | El alias ya está en uso              |
| 422    | Error de validación                  |

**Ejemplo**

```json
POST /urls
Authorization: Bearer <token>
{
  "url": "https://example.com/pagina-muy-larga",
  "alias": "mi-link"
}

→ 201
{
  "id": 1,
  "code": "mi-link",
  "original_url": "https://example.com/pagina-muy-larga",
  "user_id": 1,
  "created_at": "2026-05-28 03:17:43"
}
```

---

### GET /urls

Devuelve todas las URLs registradas. Endpoint público.

**Respuestas**

| Status | Descripción          |
|--------|----------------------|
| 200    | Array de registros   |

---

### DELETE /urls/:id

Elimina una URL propia. Requiere autenticación.

**Respuestas**

| Status | Descripción                          |
|--------|--------------------------------------|
| 204    | Eliminada correctamente              |
| 401    | Token ausente o inválido             |
| 403    | La URL pertenece a otro usuario      |
| 404    | URL no encontrada                    |

---

### GET /:code

Redirige a la URL original y registra un click. Endpoint público.

**Respuestas**

| Status | Descripción                   |
|--------|-------------------------------|
| 301    | Redirección a la URL original |
| 404    | Código no encontrado          |

---

## Dashboard

### GET /dashboard

Devuelve el resumen de URLs y actividad del usuario autenticado.

**Respuestas**

| Status | Descripción              |
|--------|--------------------------|
| 200    | Datos del dashboard      |
| 401    | Token ausente o inválido |

**Cuerpo de la respuesta**

```json
{
  "summary": {
    "total_urls": 5,
    "total_clicks": 142
  },
  "urls": [
    {
      "id": 1,
      "code": "mi-link",
      "original_url": "https://example.com",
      "created_at": "2026-05-20 04:23:22",
      "total_clicks": 37
    }
  ],
  "trends": {
    "urls_by_week": [
      { "week": "2026-W20", "created": 2 },
      { "week": "2026-W21", "created": 3 }
    ],
    "clicks_by_day": [
      { "day": "2026-05-20", "clicks": 10 },
      { "day": "2026-05-21", "clicks": 8 }
    ]
  }
}
```

**Notas**

- `urls` está ordenado por `created_at` descendente.
- `urls_by_week` cubre las últimas 8 semanas; sólo se incluyen semanas con al menos una URL creada.
- `clicks_by_day` cubre los últimos 30 días; sólo se incluyen días con al menos un click.

---

## Health

### GET /health

Verifica que el servidor esté en línea. Útil para monitoreo.

**Respuestas**

| Status | Descripción                                        |
|--------|----------------------------------------------------|
| 200    | `{ "status": "ok", "timestamp": "<ISO 8601>" }`   |
