# PLAN_DOCUMIND.md: Plan de implementación para el agente

> **Para el agente (Claude Code):** lee este documento completo antes de tocar código. El proyecto **ya tiene una base escrita** (todas las carpetas de abajo). Esa base **nunca se compiló** porque se escribió en un entorno sin npm. Tu trabajo es: (1) hacerla compilar, (2) conectarla a servicios reales y verificar cada función, (3) endurecerla y pulirla para un portafolio. Trabaja por fases, en orden, y no pases a la siguiente sin cumplir sus criterios de aceptación.

---

## 1. Qué es DocuMind

Un SaaS multi-empresa (multi-tenant) que convierte los manuales, políticas y FAQs de una empresa en un **asistente de IA que responde con citas** (documento y página).

- **Usuarios internos:** chatean en el panel.
- **Clientes finales:** chatean desde un **widget** embebido en la web de la empresa.
- **Dueño:** ve analítica (preguntas frecuentes, preguntas sin respuesta, satisfacción) y gestiona el plan (Stripe).

**Objetivo del proyecto:** pieza de portafolio para Upwork que demuestre RAG, Next.js, Supabase (RLS + pgvector) y Stripe. Debe verse profesional, funcionar en una demo en vivo y tener un README impecable.

---

## 2. Stack (no cambiar sin motivo fuerte)

| Capa | Tecnología |
|---|---|
| Framework | Next.js 15 (App Router), React 19, TypeScript estricto |
| Estilos | Tailwind CSS 4 (`@tailwindcss/postcss`), íconos `lucide-react` |
| Auth / DB / Archivos | Supabase: Auth (email + contraseña), Postgres + `pgvector`, Storage privado, RLS |
| IA | OpenAI: `text-embedding-3-small` (1536 dimensiones) y `gpt-4o-mini` para respuestas |
| Pagos | Stripe: Checkout (suscripción), Customer Portal y webhooks |
| Parsers | `unpdf` (PDF por página), `mammoth` (DOCX) |
| Validación | `zod` |
| Deploy | Vercel |

> Si al instalar, `npm` resuelve Next 16+ y algo se rompe, **fija Next 15** (`"next": "~15.5.0"`) en lugar de migrar. En Next 16, `middleware.ts` pasa a llamarse `proxy.ts`; no migres salvo que el usuario lo pida.

---

## 3. Estructura existente

```
app/
  page.tsx                         Landing (hero, features, pricing)
  layout.tsx, globals.css          Layout raíz + tema Tailwind (colores brand-*)
  login/page.tsx, actions.ts       Login/registro con server actions
  auth/callback/route.ts           Confirmación de email
  app/page.tsx, actions.ts         Lista de workspaces + crear workspace (RPC create_workspace)
  app/[workspaceId]/layout.tsx     Verifica membresía + Sidebar
  app/[workspaceId]/chat           Chat interno
  app/[workspaceId]/documents      Subida + tabla de documentos
  app/[workspaceId]/analytics      Métricas
  app/[workspaceId]/widget         Snippet + ajustes (server action updateWidgetSettings)
  app/[workspaceId]/billing        Plan, uso, botones de Stripe
  embed/[key]/page.tsx             UI de chat dentro del iframe del widget
  api/chat/route.ts                Chat autenticado (streaming)
  api/widget/chat/route.ts         Chat público por widget_key (streaming)
  api/documents/route.ts           POST: subir + indexar
  api/documents/[id]/route.ts      DELETE
  api/feedback/route.ts            👍/👎
  api/stripe/{checkout,portal,webhook}/route.ts
components/                        chat-panel, upload-zone, sidebar, delete-document-button, copy-snippet, billing-buttons
lib/
  rag/extract.ts                   Extrae texto (PDF por página)
  rag/chunk.ts                     Fragmentos de ~1200 caracteres con 200 de solapamiento
  rag/openai.ts                    Cliente, embeddings, toVector()
  rag/ingest.ts                    extraer → fragmentar → embeddings → insertar → status
  rag/answer.ts                    retrieve + streamAnswer (protocolo de stream, NO_ANSWER)
  rag/conversations.ts             Reusar o crear conversación
  supabase/{server,admin,client}.ts
  workspaces.ts                    requireUser, getSessionUser, getWorkspace, getRole, json
  usage.ts, plans.ts, analytics.ts, stripe.ts, types.ts
middleware.ts                      Refresca la sesión y protege /app
public/widget.js                   Script embebible (botón + iframe)
supabase/migrations/0001_init.sql  Esquema, RLS, RPCs, bucket
samples/                           3 documentos demo (empresa ficticia BrightVolt Solar)
README.md, CONFIGURACION.md
```

---

## 4. Diseño clave (respétalo)

### 4.1 Modelo de datos (`0001_init.sql`)
- `workspaces`: plan (`free`/`pro`), campos de Stripe, `widget_key` (único, aleatorio), `widget_enabled`, `allowed_domains[]`, `assistant_name`, `welcome_message`.
- `workspace_members`: `(workspace_id, user_id)` con rol `owner`/`member`.
- `documents`: `kind`, `status` (`processing`/`ready`/`failed`), `page_count`, `chunk_count`, `error`, `storage_path`.
- `chunks`: `content`, `page`, `embedding vector(1536)` con índice HNSW de coseno.
- `conversations`: `source` (`app`/`widget`).
- `messages`: `role`, `content`, `citations jsonb`, `top_similarity`, `answered`, `feedback`.
- Funciones: `is_member()`, `is_owner()` (security definer), `create_workspace(p_name)`, y `match_chunks(...)`, que solo puede ejecutar el service role.

### 4.2 Seguridad
- RLS activado en todas las tablas. Lectura solo para miembros; actualización de `workspaces` solo para el dueño.
- **Permisos por columna:** `authenticated` solo puede actualizar `name, widget_enabled, allowed_domains, assistant_name, welcome_message`. Nunca `plan` ni los campos de Stripe.
- `chunks`, Storage y `match_chunks` **solo se usan desde el servidor** con el cliente admin. Toda ruta API **primero verifica la membresía** con el cliente del usuario (RLS) y solo después usa el cliente admin.
- `SUPABASE_SERVICE_ROLE_KEY` jamás llega al navegador (`lib/supabase/admin.ts` importa `server-only`).

### 4.3 Flujo RAG
1. **Ingesta** (`POST /api/documents`): valida la extensión y el tamaño (≤10 MB) y el límite del plan → inserta `documents` (processing) → sube a Storage `{ws}/{docId}/{archivo}` → `ingestDocument` → `ready` o `failed` con el error.
2. **Pregunta** (`streamAnswer`): guarda el mensaje del usuario → genera el embedding de la pregunta (si es corta, se le añade la pregunta anterior) → `match_chunks` (top 6) → filtra por `RAG_MIN_SIMILARITY` (0.3 por defecto) → fuentes numeradas.
   - Sin fuentes: devuelve un texto de respaldo y marca `answered=false`, sin llamar al modelo.
   - Con fuentes: el modelo responde solo con ellas y cita `[n]`. Si no encuentra la respuesta, empieza con `[[NO_ANSWER]]`. Ese marcador se quita del stream y se marca `answered=false`.
3. **Protocolo de stream** (no cambiar sin actualizar `chat-panel.tsx`): primero el texto plano, luego el carácter `\u001E`, luego un JSON `{ messageId, answered, citations }`. La cabecera `X-Conversation-Id` lleva el id de la conversación.

### 4.4 Widget
`widget.js` crea un botón flotante y un iframe a `/embed/{widget_key}`. La página embed verifica el **Referer** contra `allowed_domains` (incluye subdominios y el propio dominio de la app; si no hay Referer, se bloquea cuando hay dominios configurados). El chat del widget llama a `/api/widget/chat` desde el mismo origen, así que no necesita CORS.

### 4.5 Planes (`lib/plans.ts`)
- Free: 5 documentos y 100 preguntas al mes.
- Pro: $29/mes, 200 documentos y 5000 preguntas al mes.
- El webhook de Stripe es la única fuente de verdad de `plan`.

---

## 5. Reglas para el agente

1. **No reescribas desde cero.** Corrige y completa la base existente. Cambia la arquitectura solo si algo es imposible, y explica por qué.
2. Después de cada fase: `npm run typecheck` y `npm run build` sin errores. Haz un commit por fase (`feat: fase N - ...`).
3. No desactives RLS, no expongas el service role, no cambies la dimensión de los embeddings (1536) sin una migración nueva.
4. Los cambios de esquema van en **migraciones nuevas** (`0002_...sql`). No edites `0001` una vez aplicada.
5. La UI va en inglés (el público son clientes de Upwork). Los comentarios del código también en inglés y breves.
6. No inventes claves. Si falta una variable de entorno, detente y pídesela al usuario indicando exactamente cuál y dónde obtenerla.
7. Usa los `samples/` para todas las pruebas manuales.
8. Al terminar cada fase, reporta: qué hiciste, qué verificaste y cómo, y qué quedó pendiente.

---

## 6. Fases

### Fase 0: Instalar y compilar
**Tareas**
- `npm install`, crear `.env.local` desde `.env.example`.
- `npm run typecheck` y `npm run build`. Corregir **todos** los errores. Puntos sospechosos que conviene revisar primero:
  - Tipos e import de `mammoth` en `lib/rag/extract.ts` (si no trae tipos, añade `types/mammoth.d.ts`).
  - API de `unpdf` (`getDocumentProxy`, `extractText(pdf, { mergePages: false })`).
  - Tipos de Stripe en el webhook (narrowing por `event.type`) y la versión del SDK.
  - `@apply` en `globals.css` con Tailwind 4 (clases `btn-primary`, `card`, `input`).
  - Firmas de `params`/`searchParams` como `Promise` (Next 15).
- `git init` y primer commit si no existe el repositorio.

**Aceptación:** `typecheck` y `build` pasan. `npm run dev` abre la landing en `http://localhost:3000`.

### Fase 1: Supabase
**Tareas**
- Con las credenciales del usuario, aplicar `supabase/migrations/0001_init.sql` (CLI `supabase db push` o el SQL Editor).
- Configurar Auth: Site URL `http://localhost:3000`, redirect `.../auth/callback`. Para desarrollo, la confirmación de email puede estar desactivada.
- Crear `supabase/tests/rls_checks.sql` con consultas que demuestren que:
  - El usuario A no ve el workspace, los documentos ni los mensajes del usuario B.
  - Un miembro (no dueño) no puede actualizar `workspaces`.
  - Un dueño no puede actualizar `plan` ni `stripe_customer_id` (debe fallar por permisos de columna).
  - `authenticated` no puede ejecutar `match_chunks` ni leer `chunks`.

**Aceptación:** registro, login, crear workspace y cerrar sesión funcionan. Las pruebas de RLS pasan y su resultado queda documentado.

### Fase 2: Ingesta de documentos
**Tareas**
- Subir los 3 archivos de `samples/`. Verificar `status=ready`, `chunk_count > 0` y `page_count=3` en el PDF.
- Verificar en la DB que los `chunks` del PDF tengan `page` 1, 2 y 3.
- Probar los errores: archivo `.exe` (415), archivo de más de 10 MB (413), PDF escaneado sin texto (`failed` con un mensaje claro), límite de 5 documentos en Free (402).
- Eliminar un documento: desaparecen la fila, sus `chunks` (cascada) y el archivo en Storage.

**Aceptación:** todo lo anterior funciona y la tabla de la UI refleja cada estado.

### Fase 3: Chat con citas
**Tareas**
- Probar en el chat interno:
  - "My inverter shows E-03, what should I do?" → pasos de reinicio + cita del manual.
  - "Is a technician visit free if E-03 keeps coming back?" → cita del PDF **con página 2**.
  - "¿Cuánto cuesta mover el sistema?" → responde en español con la cita de la FAQ ($1,450).
  - "Do you sell pizza?" → respaldo honesto, `answered=false`, sin citas.
  - Una pregunta de seguimiento corta ("and the battery?") debe usar el contexto anterior.
- Verificar que el stream se vea progresivo, que las insignias `[n]` y las tarjetas de fuente se muestren, y que 👍/👎 se guarden en `messages.feedback`.
- "New chat" reinicia la conversación.
- Ajustar `RAG_MIN_SIMILARITY` si las preguntas válidas caen al respaldo, o si las irrelevantes reciben respuesta. Documentar el valor final.

**Aceptación:** las 5 pruebas se comportan como se describe.

### Fase 4: Widget
**Tareas**
- Crear `public/demo-site.html`: una página falsa de "BrightVolt Solar" que cargue `widget.js` con la `data-key` de un workspace de prueba (instrucciones en un comentario dentro del archivo).
- Verificar: el botón abre y cierra el iframe, el chat responde, el feedback funciona, se respeta `data-color`, y en móvil el iframe se ajusta al ancho de la pantalla.
- `allowed_domains`: vacío → funciona en cualquier sitio; con `example.com` → la demo local se bloquea con el mensaje "not enabled for this website"; con `localhost` → funciona.
- Desactivar el widget → "not available".

**Aceptación:** todo lo anterior verificado.

### Fase 5: Analítica
**Tareas**
- Después de las pruebas anteriores, revisar que Analytics muestre preguntas, conversaciones, tasa de respuesta, satisfacción, barras por día, preguntas sin respuesta ("Do you sell pizza?") y documentos más citados.
- Estados vacíos correctos para un workspace nuevo.

**Aceptación:** los números coinciden con lo que hay en la tabla `messages`.

### Fase 6: Stripe (modo de prueba)
**Tareas**
- Con las claves del usuario: crear el producto y precio Pro ($29/mes) si no existen, y configurar `STRIPE_PRO_PRICE_ID`.
- `stripe listen --forward-to localhost:3000/api/stripe/webhook`.
- Flujo: Upgrade → Checkout con `4242 4242 4242 4242` → vuelve a `/billing?success=1` → el webhook pone `plan='pro'` → los límites cambian.
- Portal: cancelar la suscripción → `customer.subscription.deleted` → `plan='free'`.
- Un miembro no dueño no ve los botones, y la API responde 403.

**Aceptación:** subir y bajar de plan funcionan de punta a punta.

### Fase 7: Endurecimiento
**Tareas**
- **Rate limit** en `/api/widget/chat` (y opcionalmente en `/api/chat`). Sin servicios externos: migración `0002_rate_limits.sql` con una tabla `rate_limits(key text, window_start timestamptz, count int)` y una función `hit_rate_limit(key, limit, window_seconds)`. Límite de 20 mensajes por minuto por IP + widget_key. Responder 429 con un mensaje amable.
- Manejar errores de OpenAI (clave inválida, cuota agotada) con mensajes claros en la UI y logs en el servidor.
- `loading.tsx` con esqueletos en chat, documents y analytics. Un `not-found.tsx` simple.
- Revisión de accesibilidad básica (labels, foco, contraste) y responsive (sidebar en móvil).
- Revisar que ninguna respuesta de la API filtre detalles internos.

**Aceptación:** la prueba de 25 mensajes rápidos al widget devuelve 429 después del 20; la build pasa.

### Fase 8: Pulido para el portafolio y deploy
**Tareas**
- Script `scripts/seed-demo.ts` (con `tsx`) que cree un usuario demo, el workspace "BrightVolt Support", suba e indexe los `samples/` y genere unas 30 preguntas de ejemplo repartidas en 14 días, para que la analítica se vea llena. Usar el service role desde variables de entorno.
- Desplegar en Vercel con las variables configuradas, registrar la URL de producción en Supabase Auth y crear el webhook de Stripe de producción (modo test).
- Actualizar el README: URL de la demo, credenciales demo (solo lectura si es posible), capturas (`docs/screenshots/`: landing, chat con citas, documentos, analítica, widget) y GIF opcional.
- Revisar los textos de la landing: sin errores, y los mismos precios y límites que `lib/plans.ts`.

**Aceptación:** demo pública funcionando, README completo y seed reproducible.

### Fase 9: Mejoras opcionales (solo si el usuario lo pide)
- Invitar miembros por email.
- Vista previa de la fuente al hacer clic en la cita (abrir el PDF en la página citada con una URL firmada de Storage).
- Búsqueda híbrida (texto completo + vector) y reranking.
- Ingesta en segundo plano (cola) para archivos grandes; OCR para PDFs escaneados.
- Cambiar de proveedor de LLM (Claude) detrás de una interfaz `lib/rag/llm.ts`.

---

## 7. Variables de entorno

| Variable | Dónde se obtiene |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` en local, la URL de Vercel en producción |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API (secreta) |
| `OPENAI_API_KEY` | platform.openai.com |
| `OPENAI_CHAT_MODEL` | Opcional, `gpt-4o-mini` |
| `RAG_MIN_SIMILARITY` | Opcional, `0.3` |
| `STRIPE_SECRET_KEY`, `STRIPE_PRO_PRICE_ID` | Stripe Dashboard (modo test) |
| `STRIPE_WEBHOOK_SECRET` | Salida de `stripe listen` (local) o del endpoint en el Dashboard (producción) |

---

## 8. Checklist final (Definition of Done)

- [ ] `typecheck` y `build` sin errores
- [ ] Pruebas de RLS documentadas y pasando
- [ ] Ingesta de PDF, DOCX, MD y TXT con páginas correctas en PDF
- [ ] Chat con citas, streaming, respaldo honesto, seguimiento de contexto y feedback
- [ ] Widget funcionando en `demo-site.html` con allowlist de dominios
- [ ] Analítica con datos reales y estados vacíos
- [ ] Stripe: subir y bajar de plan de punta a punta
- [ ] Rate limit en el widget
- [ ] Seed demo, deploy en Vercel, README con capturas y URL
- [ ] Ningún secreto en el repositorio (`.env*` en `.gitignore`)
