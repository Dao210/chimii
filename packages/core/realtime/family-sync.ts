import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { WSClient } from "../api/ws-client";
import type { WSEventType } from "../types";
import { workspaceKeys } from "../workspace/queries";

const events: WSEventType[] = [
  "workspace:updated",
  "workspace:deleted",
  "member:added",
  "member:removed",
  "member:updated",
  "invitation:accepted",
  "invitation:created",
  "invitation:declined",
  "invitation:revoked",
];

export function useFamilySync(ws: WSClient | null) {
  const client = useQueryClient();
  useEffect(() => {
    if (!ws) return;
    const refresh = () => {
      void client.invalidateQueries({ queryKey: ["workspaces"] });
      void client.invalidateQueries({
        queryKey: workspaceKeys.myInvitations(),
      });
    };
    const dispose = events.map((event) => ws.on(event, refresh));
    dispose.push(ws.onReconnect(refresh));
    return () => dispose.forEach((stop) => stop());
  }, [ws, client]);
}
