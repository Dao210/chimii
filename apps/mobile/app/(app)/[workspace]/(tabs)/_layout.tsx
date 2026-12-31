import { appsFor } from "@chimii/core/registry";
import { appVisible, defaultWorkspaceApp } from "@chimii/core/paths/apps";
import { useQuery } from "@tanstack/react-query";
import { workspaceListOptions } from "@/data/queries/workspaces";
import { useWorkspaceStore } from "@/data/workspace-store";
import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useColorScheme } from "@/lib/use-color-scheme";
import { THEME } from "@/lib/theme";

export default function TabsLayout() {
  const { colorScheme } = useColorScheme();
  const theme = THEME[colorScheme];
  const slug = useWorkspaceStore((s) => s.currentWorkspaceSlug);
  const { data } = useQuery(workspaceListOptions());
  const ws = data?.find((w) => w.slug === slug);
  const visibility = (key: string) =>
    appVisible(ws, key) ? {} : { href: null };
  return (
    <Tabs
      initialRouteName={defaultWorkspaceApp(ws) ?? "build"}
      screenOptions={{
        headerShown: false,
        lazy: true,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.mutedForeground,
        tabBarStyle: { backgroundColor: theme.background },
        tabBarLabelStyle: { fontSize: 11 },
      }}
    >
      {appsFor("mobile").map(({ id, mobile }) => (
        <Tabs.Screen
          key={id}
          name={id}
          options={{
            ...visibility(id),
            title: mobile.title,
            tabBarIcon: ({ color, size }) => (
              <Ionicons name={mobile.icon} color={color} size={size} />
            ),
          }}
        />
      ))}
      <Tabs.Screen
        name="block"
        options={{
          ...visibility("block"),
          title: "Block",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="cube-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="creations"
        options={{
          ...visibility("creations"),
          title: "Creations",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="grid-outline" color={color} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
