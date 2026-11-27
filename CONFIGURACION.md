# Guía rápida de configuración (español)

Lo que tienes que hacer para que DocuMind funcione en tu PC. Se hace una sola vez y toma unos 20 minutos.

## 1. Instalar y compilar

```bash
npm install
cp .env.example .env.local
npm run typecheck   # revisa que todo compile
```

`typecheck` y `npm run build` deben terminar sin errores.

## 2. Supabase (nuevo proyecto, aparte de BookFlow)

1. Crea un proyecto nuevo en supabase.com.
2. En **SQL Editor**, pega y ejecuta `supabase/migrations/0001_init.sql` y después `supabase/migrations/0002_rate_limits.sql`.
   Opcional: ejecuta `supabase/tests/rls_checks.sql`; todas las filas deben decir PASS.
3. En **Project Settings → API**, copia en `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (nunca la subas a GitHub)
4. En **Authentication → URL Configuration**:
   - Site URL: `http://localhost:3000`
   - Redirect URLs: `http://localhost:3000/auth/callback`
5. Para probar rápido, en **Authentication → Providers → Email** desactiva "Confirm email".

## 3. OpenAI

Pon tu `OPENAI_API_KEY` en `.env.local`. Con `gpt-4o-mini` y `text-embedding-3-small`, la demo cuesta centavos.

## 4. Stripe (modo de prueba, opcional para la demo)

1. En el dashboard de Stripe (modo test), crea el producto **DocuMind Pro** con un precio mensual de $29 y copia el `price_...` en `STRIPE_PRO_PRICE_ID`.
2. Copia tu `sk_test_...` en `STRIPE_SECRET_KEY`.
3. Instala Stripe CLI y ejecuta:
   ```bash
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```
   Copia el `whsec_...` que aparece en `STRIPE_WEBHOOK_SECRET`.
4. Activa el **Customer portal** en Settings → Billing.
5. Para pagar en la demo usa la tarjeta de prueba `4242 4242 4242 4242`, con cualquier fecha futura y cualquier CVC.

Sin Stripe, todo lo demás funciona. Solo falla el botón **Upgrade**.

## 5. Probar

```bash
npm run dev
```

1. Crea una cuenta y un workspace (por ejemplo "BrightVolt Support").
2. En **Documents**, sube los 3 archivos de la carpeta `samples/`.
3. En **Chat**, pregunta:
   - "My inverter shows E-03, what should I do?"
   - "Is the technician visit free?"
   - "¿Cuánto cuesta mover el sistema?" (responde en español aunque los documentos estén en inglés)
   - "Do you sell pizza?" (debe aparecer como pregunta sin respuesta en **Analytics**)
4. En **Website widget**, abre **Preview the widget**, o abre la web de prueba
   `http://localhost:3000/demo-site.html?key=TU_WIDGET_KEY`.

Atajo: con `DEMO_PASSWORD` en `.env.local`, `npm run seed` crea el usuario demo, el workspace
"BrightVolt Support" con los documentos indexados y unas 30 preguntas repartidas en 14 días.

## 6. Para el portafolio

- Despliega en Vercel con las mismas variables y `NEXT_PUBLIC_SITE_URL` apuntando a tu dominio.
- Graba un video de 60–90 segundos: subes un PDF, haces una pregunta, se ven las citas, abres el widget en una web de prueba y muestras la analítica.
- Capturas recomendadas: landing, chat con citas, analítica y código del widget.
