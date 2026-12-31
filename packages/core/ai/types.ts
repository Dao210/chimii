export interface BuildQuestion {
  id: string;
  prompt: string;
  options: string[];
  choices?: { id: string; label: string }[];
  allow_free_text?: boolean;
}

export type BuildSessionStatus =
  | "clarifying"
  | "queued"
  | "generating"
  | "completed"
  | "failed";

export type BuildKind = "auto" | "brick" | "circuit";
export interface CircuitBuildInput {
  kit_id: string;
  catalog_version: string;
  inventory_revision: number;
  project_id?: string;
  locale?: string;
}
export interface BuildMessageInput {
  source_kind?: "brick" | "circuit";
  prompt: string;
  client_request_id: string;
  kind: BuildKind;
  circuit?: CircuitBuildInput;
  source_creation_id?: string;
  expected_content_hash?: string;
  expected_session_id?: string;
  expected_revision?: number;
  question_id?: string;
}
export interface BuildSession {
  expired?: boolean;
  conversation_id?: string;
  kind?: BuildKind;
  circuit_creation_id?: string;
  circuit?: CircuitBuildInput;
  id: string;
  prompt: string;
  status: BuildSessionStatus;
  revision?: number;
  phase?: string;
  summary?: string;
  message?: string;
  question?: BuildQuestion;
  answers: Record<string, string>;
  creation_id?: string;
  error?: string;
  created_at: string;
  updated_at: string;
}
