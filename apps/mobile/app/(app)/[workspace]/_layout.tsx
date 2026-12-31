import { useEffect } from "react";
import type { ComponentProps } from "react";
import { Redirect, Stack, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { workspaceListOptions } from "@/data/queries/workspaces";
import { useWorkspaceStore } from "@/data/workspace-store";

const SHEET_OPTIONS: ComponentProps<typeof Stack.Screen>["options"] = {
  presentation: "formSheet",
  sheetGrabberVisible: true,
  sheetAllowedDetents: [0.6, 0.95],
  sheetCornerRadius: 20,
  contentStyle: { flex: 1 },
  headerShown: false,
};
export const unstable_settings = { anchor: "(tabs)" } as const;
export default function WorkspaceLayout() {
  const { workspace: slug } = useLocalSearchParams<{ workspace: string }>();
  const { data: workspaces, isLoading } = useQuery(workspaceListOptions());
  const currentId = useWorkspaceStore((s) => s.currentWorkspaceId);
  const currentSlug = useWorkspaceStore((s) => s.currentWorkspaceSlug);
  const setCurrentWorkspace = useWorkspaceStore((s) => s.setCurrentWorkspace);

  const matched = workspaces?.find((w) => w.slug === slug);

  useEffect(() => {
    if (matched) {
      void setCurrentWorkspace(matched.id, matched.slug).catch(() => {
        // In-memory context is already synchronized; persistence can retry next launch.
      });
    }
  }, [matched, setCurrentWorkspace]);

  // Wait for the workspaces list before deciding membership — otherwise a
  // valid deep link would briefly redirect away on cold start.
  if (isLoading) return null;

  if (!matched) return <Redirect href="/select-workspace" />;
  // Mount queries and the socket only after headers match the route.
  if (currentId !== matched.id || currentSlug !== matched.slug) return null;

  return (
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="account" options={{ title: "家庭与账户" }} />
        <Stack.Screen name="circuit-inventory" options={{ title: "确认我的套件" }} />
        <Stack.Screen name="creation/[kind]/[id]/guide" options={{ title: "步骤引导" }} />
        <Stack.Screen name="switch-workspace" options={SHEET_OPTIONS} />
        <Stack.Screen
          name="more/settings"
          options={{ title: "Settings", headerBackTitle: "Back" }}
        />
        <Stack.Screen
          name="more/settings/profile"
          options={{ title: "Profile", headerBackTitle: "Settings" }}
        />
      </Stack>
  );
}
