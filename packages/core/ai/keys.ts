export const aiKeys = {
  conversation: (wsId: string, id: string) =>
    ["ai", wsId, "conversation", id] as const,
  session: (wsId: string, id: string) => ["ai", wsId, "session", id] as const,
};
