/**
 * Seeds a ready-to-show demo: a demo user, the "BrightVolt Support" workspace with
 * the samples/ documents indexed, and ~30 real questions spread over the last 14 days
 * so Analytics looks alive.
 *
 *   npm run seed
 *
 * Reads .env.local. Needs NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 * OPENAI_API_KEY and DEMO_PASSWORD (DEMO_EMAIL is optional). Safe to re-run: it
 * deletes the demo workspace and rebuilds it.
 *
 * Runs with the "react-server" condition so the app's `server-only` imports resolve.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

try {
  process.loadEnvFile(".env.local");
} catch {
  // Fall back to variables already in the environment.
}

const WORKSPACE_NAME = "BrightVolt Support";
const DAYS = 14;
const SAMPLES_DIR = path.join(process.cwd(), "samples");

// Conversations: each inner array is one chat, in order. Mix of app and widget, EN and ES,
// follow-ups, and questions the docs don't cover (they show up as "unanswered").
const CONVERSATIONS: { source: "app" | "widget"; questions: string[] }[] = [
  { source: "widget", questions: ["My inverter shows E-03, what should I do?", "Is a technician visit free if E-03 keeps coming back?"] },
  { source: "widget", questions: ["What does a blinking red light mean?"] },
  { source: "app", questions: ["How long is the inverter warranty?", "and the battery?"] },
  { source: "widget", questions: ["¿Cuánto cuesta mover el sistema?"] },
  { source: "widget", questions: ["Do you sell pizza?"] },
  { source: "app", questions: ["How do I make a warranty claim?", "How long do approved repairs take?"] },
  { source: "widget", questions: ["Can I add a battery later?", "How much does it cost?"] },
  { source: "widget", questions: ["What happens during a power outage?"] },
  { source: "widget", questions: ["My app says E-20, what do I do?"] },
  { source: "app", questions: ["Is storm damage covered by the warranty?"] },
  { source: "widget", questions: ["Do you offer financing?"] },
  { source: "widget", questions: ["How long does installation take?", "And grid approval?"] },
  { source: "widget", questions: ["Can I cancel my order?"] },
  { source: "app", questions: ["What should I do with error E-12?"] },
  { source: "widget", questions: ["Do you install EV chargers?"] },
  { source: "widget", questions: ["¿Qué significa la luz ámbar fija?"] },
  { source: "widget", questions: ["Does the warranty transfer if I sell my house?"] },
  { source: "app", questions: ["Can I extend the inverter warranty?"] },
  { source: "widget", questions: ["What are your office hours?"] },
  { source: "widget", questions: ["The battery shows E-07, what now?"] },
  { source: "widget", questions: ["How do I see my savings?"] },
  { source: "app", questions: ["Can I clean the panels with a pressure washer?"] },
];

/** Deterministic pseudo-random numbers so every seed run looks the same. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fail(message: string): never {
  console.error(`\n✖ ${message}`);
  process.exit(1);
}

async function main() {
  const missing = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "OPENAI_API_KEY", "DEMO_PASSWORD"].filter(
    (k) => !process.env[k],
  );
  if (missing.length) fail(`Missing environment variables in .env.local: ${missing.join(", ")}`);

  // Imported after the env file is loaded (some modules read env at import time).
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const { detectKind } = await import("@/lib/rag/extract");
  const { ingestDocument } = await import("@/lib/rag/ingest");
  const { resolveConversation } = await import("@/lib/rag/conversations");
  const { streamAnswer, STREAM_SEPARATOR } = await import("@/lib/rag/answer");

  const admin = createAdminClient();
  const email = (process.env.DEMO_EMAIL || "demo@example.com").toLowerCase();
  const password = process.env.DEMO_PASSWORD!;
  const random = mulberry32(42);

  // 1. Demo user (created confirmed, password kept in sync with DEMO_PASSWORD).
  console.log(`• Demo user: ${email}`);
  const { data: list, error: listError } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (listError) fail(`Could not list users: ${listError.message}`);
  let userId = list.users.find((u) => u.email?.toLowerCase() === email)?.id;
  if (userId) {
    const { error } = await admin.auth.admin.updateUserById(userId, { password });
    if (error) fail(`Could not update the demo user: ${error.message}`);
  } else {
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error || !data.user) fail(`Could not create the demo user: ${error?.message}`);
    userId = data.user.id;
  }

  // 2. Remove a previous demo workspace (files first, then rows; rows cascade).
  const { data: memberships } = await admin
    .from("workspace_members")
    .select("workspace_id, workspaces(name)")
    .eq("user_id", userId);
  const old = ((memberships ?? []) as unknown as { workspace_id: string; workspaces: { name: string } | null }[])
    .filter((m) => m.workspaces?.name === WORKSPACE_NAME)
    .map((m) => m.workspace_id);
  for (const wsId of old) {
    const { data: docs } = await admin.from("documents").select("storage_path").eq("workspace_id", wsId);
    const paths = (docs ?? []).map((d) => d.storage_path as string);
    if (paths.length) await admin.storage.from("documents").remove(paths);
    await admin.from("workspaces").delete().eq("id", wsId);
  }
  if (old.length) console.log(`• Removed ${old.length} previous demo workspace(s)`);

  // 3. Workspace + owner membership.
  const { data: ws, error: wsError } = await admin
    .from("workspaces")
    .insert({
      name: WORKSPACE_NAME,
      assistant_name: "BrightVolt Assistant",
      welcome_message: "Hi! I can help with error codes, warranty, installation and billing. What do you need?",
    })
    .select("id, widget_key, assistant_name")
    .single();
  if (wsError || !ws) fail(`Could not create the workspace: ${wsError?.message}`);
  const { error: memberError } = await admin
    .from("workspace_members")
    .insert({ workspace_id: ws.id, user_id: userId, role: "owner" });
  if (memberError) fail(`Could not add the owner: ${memberError.message}`);
  console.log(`• Workspace "${WORKSPACE_NAME}" (${ws.id})`);

  // 4. Upload and index samples/.
  for (const file of readdirSync(SAMPLES_DIR).sort()) {
    const kind = detectKind(file);
    if (!kind) continue;
    const buffer = readFileSync(path.join(SAMPLES_DIR, file));
    const documentId = crypto.randomUUID();
    const storagePath = `${ws.id}/${documentId}/${file}`;

    const { error: docError } = await admin.from("documents").insert({
      id: documentId,
      workspace_id: ws.id,
      name: file,
      kind,
      size_bytes: buffer.length,
      storage_path: storagePath,
      status: "processing",
      created_by: userId,
    });
    if (docError) fail(`Could not insert ${file}: ${docError.message}`);
    const { error: upError } = await admin.storage.from("documents").upload(storagePath, buffer, { upsert: true });
    if (upError) fail(`Could not upload ${file}: ${upError.message}`);

    await ingestDocument(admin, { workspaceId: ws.id, documentId, buffer, kind });
    const { data: doc } = await admin
      .from("documents")
      .select("status, chunk_count, page_count, error")
      .eq("id", documentId)
      .single();
    if (doc?.status !== "ready") fail(`Indexing ${file} failed: ${doc?.error ?? "unknown error"}`);
    console.log(`  ✓ ${file}: ${doc.chunk_count} chunks${doc.page_count ? `, ${doc.page_count} pages` : ""}`);
  }

  // 5. Ask the questions through the real RAG pipeline, then backdate them.
  const total = CONVERSATIONS.reduce((n, c) => n + c.questions.length, 0);
  console.log(`• Asking ${total} questions in ${CONVERSATIONS.length} conversations…`);
  let answered = 0;

  for (const [i, convo] of CONVERSATIONS.entries()) {
    const conversationId = await resolveConversation(admin, {
      workspaceId: ws.id,
      source: convo.source,
      userId: convo.source === "app" ? userId : null,
    });

    // Spread conversations over the window, oldest first, at a random time of day.
    const daysAgo = DAYS - 1 - Math.floor((i / CONVERSATIONS.length) * DAYS);
    const start = new Date();
    start.setUTCDate(start.getUTCDate() - daysAgo);
    start.setUTCHours(8 + Math.floor(random() * 10), Math.floor(random() * 60), 0, 0);
    if (start > new Date()) start.setTime(Date.now() - 60 * 60 * 1000);
    let at = start.getTime();

    await admin.from("conversations").update({ created_at: new Date(at).toISOString() }).eq("id", conversationId);

    for (const question of convo.questions) {
      const res = await streamAnswer({
        admin,
        workspaceId: ws.id,
        conversationId,
        question,
        assistantName: ws.assistant_name,
      });
      const raw = await res.text();
      const meta = JSON.parse(raw.split(STREAM_SEPARATOR)[1] ?? "{}") as { messageId?: string; answered?: boolean };
      if (!meta.messageId) fail(`No answer metadata for "${question}"`);
      if (meta.answered) answered++;

      // The newest user message in this conversation is the one we just asked.
      const { data: userMsg } = await admin
        .from("messages")
        .select("id")
        .eq("conversation_id", conversationId)
        .eq("role", "user")
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      const roll = random();
      const feedback = meta.answered ? (roll < 0.6 ? 1 : roll < 0.75 ? -1 : null) : roll < 0.5 ? -1 : null;

      await admin.from("messages").update({ created_at: new Date(at).toISOString() }).eq("id", userMsg!.id);
      await admin
        .from("messages")
        .update({ created_at: new Date(at + 4000).toISOString(), feedback })
        .eq("id", meta.messageId);
      at += 60_000 + Math.floor(random() * 120_000);

      console.log(`  ${meta.answered ? "✓" : "∅"} ${question}`);
    }
  }

  console.log(`\nDone. ${answered}/${total} answered from the documents.`);
  console.log(`Sign in as ${email} · widget key: ${ws.widget_key}`);
}

main().catch((err) => fail(err instanceof Error ? err.stack ?? err.message : String(err)));
