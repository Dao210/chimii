import { useQuery } from "@tanstack/react-query";
import { defaultWorkspaceApp } from "@chimii/core/paths/apps";
import { workspaceListOptions } from "@/data/queries/workspaces";
import { ActivityIndicator, View } from "react-native";
import { Redirect } from "expo-router";
import { useAuthStore } from "@/data/auth-store";
import { useWorkspaceStore } from "@/data/workspace-store";

/**
 * Entry redirect. AuthInitializer (in _layout.tsx) finishes auth + slug
 * hydration before this renders meaningfully — until then, isLoading is true.
 *
 *   no user            → /login
 *   user, no slug      → /select-workspace
 *   user, slug         → configured workspace entry
 */
export default function Index() {
  const user = useAuthStore((s) => s.user);
  const isLoading = useAuthStore((s) => s.isLoading);
  const slug = useWorkspaceStore((s) => s.currentWorkspaceSlug);

  const list = useQuery({
    ...workspaceListOptions(),
    enabled: !!user && !!slug && !isLoading,
  });
  if (isLoading || list.isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator />
      </View>
    );
  }

  if (!user) return <Redirect href="/login" />;
  if (!slug) return <Redirect href="/select-workspace" />;
  const ws = list.data?.find((w) => w.slug === slug);
  if (!ws) return <Redirect href="/select-workspace" />;
  return <Redirect href={`/${slug}/${defaultWorkspaceApp(ws) ?? "build"}`} />;
}
