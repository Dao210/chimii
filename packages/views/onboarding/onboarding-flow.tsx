"use client";

import { useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { setCurrentWorkspace } from "@chimii/core/platform";
import { useAuthStore } from "@chimii/core/auth";
import { workspaceListOptions } from "@chimii/core/workspace/queries";
import type { Workspace } from "@chimii/core/types";
import { StepWorkspace } from "./steps/step-workspace";
import { useT } from "../i18n";
function OnboardingSurface({ children }: { children: ReactNode }) {
  return (
    <div className="chimii-onboarding-surface h-full min-h-0 bg-background text-foreground">
      {children}
    </div>
  );
}

import { api } from "@chimii/core/api";
export function OnboardingFlow({
  onComplete,
}: {
  onComplete: (workspace: Workspace) => void;
}) {
  const { t } = useT("onboarding");
  const { data, isPending, error, refetch } = useQuery(workspaceListOptions());
  const [selected, setSelected] = useState<Workspace>();
  const saving = useRef(false);
  async function finish(ws: Workspace) {
    if (saving.current) return;
    saving.current = true;
    setSelected(ws);
    try {
      setCurrentWorkspace(ws.slug, ws.id);
      await api.markOnboardingComplete({
        workspace_id: ws.id,
        completion_path: "full",
      });
      await useAuthStore.getState().refreshMe();
      onComplete(ws);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t(($) => $.errors.skip_failed),
      );
    } finally {
      saving.current = false;
    }
  }
  if (isPending) return null;
  return (
    <OnboardingSurface>
      {error ? (
        <button onClick={() => void refetch()}>{error.message}</button>
      ) : (
        <StepWorkspace
          key={selected?.id}
          existing={selected ?? data?.[0] ?? null}
          onCreated={finish}
        />
      )}
    </OnboardingSurface>
  );
}
