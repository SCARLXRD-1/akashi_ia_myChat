# 🤖 Akashi AI

Asistente personal de IA, **multi-provider y 100 % gratuito**, mantenido por **AKASHI DEV**.

Frontend web vanilla (HTML/CSS/JS) servido por el propio backend Express, persistencia local en **SQLite**, streaming en tiempo real por **WebSocket** (con fallback HTTP) y diseño 100 % responsive (móvil, tablet y desktop).

> 🔒 **Privado y open source**: las claves de los providers viven solo en `backend/.env` (nunca se suben al repositorio). El proyecto es de portafolio y se publica sin secretos, datos ni claves expuestas.

---

## ✨ Características

- **Multi-provider con fallback automático**:
  - [Groq](https://console.groq.com/keys) — free tier sin tarjeta, muy rápido.
  - [OpenRouter](https://openrouter.ai/settings/keys) — cientos de modelos, filtra solo los `:free`.
  - [Ollama](https://ollama.com/) — modelos locales (o Ollama Cloud).
  - Si un provider falla o no está disponible, pasa al siguiente automáticamente.
- **Streaming en tiempo real** vía WebSocket (`/ws`) con botón de **detener**; fallback transparente a HTTP (`POST /api/chat`).
- **Memoria persistente**: hechos («Recuerda que…») y contexto de conversación en SQLite.
- **Búsqueda de conversaciones** por título o contenido (`?q=`).
- **Resumen de conversaciones en streaming** (botón en la topbar, oculto hasta tener chat).
- **Editar/borrar mensajes**: recorta la conversación desde cualquier mensaje.
- **Subida de archivos** (base64, sin multipart): textos (`.txt .md .json .csv`) e imágenes para modelos con visión.
- **Tres temas** con variables CSS (`light` / `dark` / `cielo`).
- **Zero CDN**: fuentes (Fraunces + Karla) empaquetadas localmente en `frontend/fonts/`.
- Panel de configuración, uso de tokens por provider, sidebar de conversaciones, píldoras de estado y logo animado «prompt de terminal».

---

## 🚀 Instalación

Requisitos: **Node.js ≥ 20** (incluye `npm`).

```bash
# 1. Clona el repositorio
git clone https://github.com/<tu-usuario>/akashi-ai.git
cd akashi-ai

# 2. Instala las dependencias del backend
cd backend
npm install

# 3. Crea tu archivo de entorno local (¡NUNCA se sube!)
cp .env.example .env
```

> ⚠️ El archivo `.env` está en `.gitignore`: tus claves se quedan solo en tu máquina.

---

## 🔑 Configura tus proveedores de IA

Abre `backend/.env` y pega ahí las claves de tus proveedores favoritos:

| Proveedor | Variable | Dónde consigo la clave |
|---|---|---|
| **Groq** (recomendado, gratis y rápido) | `GROQ_API_KEY=` | https://console.groq.com/keys |
| **OpenRouter** (todos los modelos `:free`) | `OPENROUTER_API_KEY=` | https://openrouter.ai/settings/keys |
| **Ollama** (local, sin clave) | `OLLAMA_URL=` | http://127.0.0.1:11434 (o Ollama Cloud) |

Ejemplo:

```bash
GROQ_API_KEY=gsk_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
OPENROUTER_API_KEY=sk-or-v1-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
OLLAMA_URL=http://127.0.0.1:11434
```

Otras variables útiles (todas ya documentadas en `.env.example`):

| Variable | Descripción |
|---|---|
| `PORT` / `HOST` | Dirección del servidor (por defecto `127.0.0.1:3000`) |
| `PROVIDER_PRIORITY` | Orden de fallback entre providers (p. ej. `groq,openrouter,ollama`) |
| `GROQ_DEFAULT_MODEL` / `OPENROUTER_DEFAULT_MODEL` / `DEFAULT_MODEL` | Modelo por defecto de cada provider |
| `MAX_MESSAGE_LENGTH` | Límite de longitud de mensajes |
| `MAX_UPLOAD_MB` / `MAX_ATTACHMENTS` / `MAX_EXTRACT_CHARS` | Límites de subida de archivos |

Solo necesitas **una** clave para que funcione (con la primera del `PROVIDER_PRIORITY` que tenga key). Puedes usar solo Groq, solo OpenRouter, solo Ollama o combinarlos.

---

## ▶️ Arranque

### Desarrollo (con recarga automática)

```bash
cd backend
npm run dev
```

→ http://127.0.0.1:3000

### Producción

```bash
cd backend
npm start
```

---

## 🔌 API

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/status` | Estado del backend y providers |
| `POST` | `/api/chat` | Chat streaming (texto plano) |
| `WS` | `/ws` | Chat streaming por WebSocket |
| `POST` | `/api/upload` | Subida de archivos (JSON base64) |
| `GET` | `/api/conversations?q=` | Lista de conversaciones (con búsqueda) |
| `GET` | `/api/conversations/:id` | Detalle y mensajes |
| `DELETE` | `/api/conversations/:id` | Borrar conversación |
| `DELETE` | `/api/conversations/:id/messages/:messageId` | Recorta la conversación desde ese mensaje |
| `POST` | `/api/conversations/:id/summarize` | Resumen en streaming |
| `GET` | `/api/memory` · `DELETE` `/api/memory` | Hechos recordados |
| `GET` | `/api/usage` | Uso de tokens por provider |

### WebSocket

El cliente envía:

```json
{
  "type": "chat",
  "id": "uuid-local",
  "message": "Hola",
  "conversation_id": null,
  "provider": null,
  "model": null,
  "memory": true,
  "attachments": []
}
```

El servidor responde eventos `chunk`, `done` (con `conversation_id`), `error` y `stopped`, todos con el mismo `id`. `{"type":"stop"}` cancela el stream.

---

## 📁 Estructura

```
akashi-ai/
├── backend/
│   ├── src/
│   │   ├── server.js            # Express + WebSocket + estáticos
│   │   ├── websocket.js         # Servidor WS (/ws)
│   │   ├── config.js            # Config desde .env
│   │   ├── db.js                # SQLite (better-sqlite3)
│   │   ├── routes/              # status, chat, upload, usage, memory, conversations
│   │   └── services/            # chat-service (HTTP+WS), ai-service, memory-service, uploads-service
│   ├── providers/               # base, groq, openrouter, ollama
│   └── .env.example             # Plantilla de configuración (sin claves)
├── frontend/
│   ├── index.html               # Meta tags + Open Graph
│   ├── css/                     # themes.css, chat.css (@font-face locales)
│   ├── js/                      # chat.js (WS + fallback HTTP, upload base64)
│   └── fonts/                   # Fraunces + Karla (woff2)
```

---

## 🛠️ Tecnologías

Node.js · Express 5 · better-sqlite3 · ws · HTML/CSS/JS vanilla (sin frameworks)

---

## 🛡️ Seguridad y privacidad

- Las claves de API solo existen en `backend/.env`, que está en `.gitignore` y **no se sube al repositorio**.
- La base de datos (`backend/data/`) y los archivos subidos también están en `.gitignore`.
- **No necesitas la base de datos para arrancar**: en el primer inicio el backend crea automáticamente la carpeta `backend/data/` y el archivo `akashi.db` (SQLite) con todas las tablas (`CREATE TABLE IF NOT EXISTS`). El directorio de subidas también se crea solo al recibir el primer archivo. Toda la configuración inicial se hace con `cp .env.example .env`.
- El servidor escucha por defecto en `127.0.0.1` (solo tu máquina).

---

## 📌 Mantenimiento

Este proyecto está **mantenido y actualizado activamente por AKASHI DEV**. Es de código abierto y forma parte del portafolio del autor.

¿Encontraste un bug o quieres proponer una mejora? Abre un issue o un pull request en el repositorio. 🚀