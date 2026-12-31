export type WSEventType =
  | "workspace:updated" | "workspace:deleted"
  | "member:added" | "member:removed" | "member:updated"
  | "invitation:created" | "invitation:accepted" | "invitation:declined" | "invitation:revoked";
export interface WSMessage { type: WSEventType; payload: unknown; actor_id?: string; actor_type?: string; }
