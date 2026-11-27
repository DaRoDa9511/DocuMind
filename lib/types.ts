export type Plan = "free" | "pro";
export type Role = "owner" | "member";

export interface Workspace {
  id: string;
  name: string;
  plan: Plan;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  widget_key: string;
  widget_enabled: boolean;
  allowed_domains: string[];
  assistant_name: string;
  welcome_message: string;
  created_at: string;
}

export type DocumentKind = "pdf" | "docx" | "txt" | "md";
export type DocumentStatus = "processing" | "ready" | "failed";

export interface DocumentRow {
  id: string;
  workspace_id: string;
  name: string;
  kind: DocumentKind;
  size_bytes: number;
  storage_path: string;
  status: DocumentStatus;
  page_count: number | null;
  chunk_count: number;
  error: string | null;
  created_at: string;
}

/** A chunk returned by the match_chunks RPC. */
export interface Match {
  id: number;
  document_id: string;
  document_name: string;
  page: number | null;
  content: string;
  similarity: number;
}

/** A numbered source attached to an assistant answer. */
export interface Citation {
  n: number;
  documentId: string;
  documentName: string;
  page: number | null;
  snippet: string;
}

export interface MessageRow {
  id: string;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  citations: Citation[];
  answered: boolean | null;
  feedback: -1 | 1 | null;
  created_at: string;
}
