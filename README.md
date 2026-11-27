# DocuMind: AI answers from your documents

DocuMind is a multi-tenant SaaS that turns a company's manuals, policies and FAQs into an AI support assistant. It answers questions from the team (in the app) and from customers (through a website widget), and every answer cites the exact document and page it came from.

**Stack:** Next.js 15 (App Router) · TypeScript · Tailwind CSS 4 · Supabase (Auth, Postgres + pgvector, Storage, RLS) · OpenAI (embeddings + chat) · Stripe (subscriptions)

<!-- TODO (phase 8): live demo URL, demo credentials and screenshots in docs/screenshots/ -->
**Live demo:** _coming soon_

## Features

- **Workspaces with roles:** each company gets an isolated knowledge base with owner and member roles.
- **Document ingestion:** PDF, DOCX, TXT and Markdown are extracted, split into overlapping chunks, embedded and stored in pgvector. PDFs keep page numbers.
- **Chat with citations:** answers stream in real time with numbered sources, like `[1] Warranty Policy · p. 2`.
- **Honest fallback:** when nothing relevant is found, or the model says the sources don't cover it, the assistant says so instead of guessing. The question is logged as unanswered.
- **Embeddable widget:** one `<script>` tag adds a chat bubble to any website, limited to the domains you allow.
- **Analytics:** questions per day, answer rate, satisfaction (👍/👎), unanswered questions and most-cited documents.
- **Billing:** Free and Pro plans with document and monthly question limits, using Stripe Checkout, the Customer Portal and webhooks.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    A[Dashboard<br/>Next.js] 
    W[Customer site<br/>widget.js → iframe]
  end
  subgraph Next.js server
    U["/api/documents"]
    C["/api/chat · /api/widget/chat"]
    S["/api/stripe/*"]
  end
  subgraph Supabase
    DB[(Postgres + pgvector<br/>RLS)]
    ST[(Storage)]
    AU[Auth]
  end
  OAI[OpenAI]
  STR[Stripe]

  A --> U --> ST
  U -->|extract · chunk · embed| OAI
  U --> DB
  A --> C
  W --> C
  C -->|embed question| OAI
  C -->|match_chunks| DB
  C -->|stream answer| OAI
  A --> S --> STR -->|webhook| S --> DB
  A --> AU
```

**How a question is answered:** the question is embedded and `match_chunks` runs a cosine search inside the workspace. Chunks above a similarity threshold become numbered sources. The model answers only from those sources and cites them, and the answer streams back to the browser. Citations, the top similarity score and the "answered" flag are stored for analytics.

## Security notes

- Row Level Security on every table. Users only read workspaces they belong to (`is_member()`), and only owners can update settings (`is_owner()`).
- Column-level grants: owners can edit the widget settings but not `plan` or the Stripe fields, which only the server writes.
- `chunks`, Storage and `match_chunks` are only reachable through the service-role key, which stays on the server. Every API route checks membership before using it.
- The widget iframe checks the parent page's domain against the workspace's allow-list.
- Rate limiting without external services: the public widget chat allows 20 messages per minute per visitor IP and widget, and the in-app chat 30 per minute per user (`hit_rate_limit()` in Postgres, HTTP 429 when exceeded).
- Errors returned to the browser never include database or provider details. OpenAI problems (invalid key, no credit, overload) show an actionable message in the app and a neutral one in the public widget.
- Stripe webhooks are verified with the signing secret.
- `supabase/tests/rls_checks.sql` proves the isolation rules: it runs each check as the `authenticated` and `anon` roles and prints PASS/FAIL.

## Getting started

### 1. Install

```bash
npm install
cp .env.example .env.local
```

### 2. Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Run the migrations in order (`0001_init.sql`, then `0002_rate_limits.sql`), either in the SQL Editor or with `supabase db push`.
3. Optional: run `supabase/tests/rls_checks.sql` in the SQL Editor. Every row should say PASS.
4. Copy the project URL, the anon key and the service-role key into `.env.local`.
5. Under Authentication → URL Configuration, set the Site URL to `http://localhost:3000` and add `http://localhost:3000/auth/callback` to the redirect URLs. For quick local testing you can turn off "Confirm email".

### 3. OpenAI

Add `OPENAI_API_KEY` to `.env.local`. The defaults are `text-embedding-3-small` for embeddings and `gpt-4o-mini` for answers.

### 4. Stripe (test mode)

1. Create a product called "DocuMind Pro" with a monthly recurring price, then copy the price ID into `STRIPE_PRO_PRICE_ID`.
2. Add `STRIPE_SECRET_KEY`.
3. Forward webhooks locally:
   ```bash
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```
   Copy the `whsec_...` it prints into `STRIPE_WEBHOOK_SECRET`.
4. Turn on the Customer Portal under Settings → Billing → Customer portal.

### 5. Run

```bash
npm run dev
```

Open http://localhost:3000, create an account and a workspace, then upload the files in `samples/`. Try asking:

- "My inverter shows E-03, what should I do?"
- "Is a technician visit free if the error keeps coming back?"
- "How much does it cost to move the system?"
- "Do you sell pizza?" (should be logged as unanswered)

### 6. Demo data and widget test page

```bash
npm run seed
```

Creates a demo user (`DEMO_EMAIL`, default `demo@example.com`, with `DEMO_PASSWORD`), the "BrightVolt Support" workspace with the samples indexed, and about 30 real questions spread over the last 14 days so Analytics has data. Re-running it rebuilds the demo workspace.

To see the widget on a "customer" website, open `http://localhost:3000/demo-site.html?key=YOUR_WIDGET_KEY` (the key is printed by the seed and shown under **Website widget**).

## Deploying to Vercel

1. Import the repo in Vercel and add the same environment variables, with `NEXT_PUBLIC_SITE_URL` set to the production URL.
2. Add the production `/auth/callback` URL in Supabase.
3. Create a Stripe webhook endpoint at `https://YOUR-DOMAIN/api/stripe/webhook` for `checkout.session.completed`, `customer.subscription.updated` and `customer.subscription.deleted`.

## Project structure

```
app/
  page.tsx                  Landing page
  login/                    Email + password auth (server actions)
  app/                      Dashboard: workspaces, chat, documents, analytics, widget, billing
  embed/[key]/              Chat UI loaded inside the widget iframe
  api/                      chat, widget/chat, documents, feedback, stripe/*
components/                 Chat panel, upload zone, sidebar…
lib/rag/                    extract → chunk → embed → retrieve → answer
lib/                        Supabase clients, plans, usage limits, analytics
public/widget.js            Embeddable script
public/demo-site.html       Fake customer website to try the widget
supabase/migrations/        Schema, RLS, vector search, rate limits
supabase/tests/             RLS and privilege checks
scripts/seed-demo.ts        Demo user, workspace and analytics data
samples/                    Demo documents (fictional company)
```

## Roadmap

- Background ingestion queue for large files, plus OCR for scanned PDFs
- Member invitations
- Hybrid search (keyword + vector) and reranking
- Source previews that open the document at the cited page
