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
      <Tabs.Screen
        name="hanzi"
        options={{
          ...visibility("hanzi"),
          title: "文字互动",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="book-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="build"
        options={{
          ...visibility("build"),
          title: "Build",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="hammer-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="circuit"
        options={{
          ...visibility("circuit"),
          title: "Circuit",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="flash-outline" color={color} size={size} />
          ),
        }}
      />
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
      <Tabs.Screen name="inbox" options={{ href: null }} />
      <Tabs.Screen name="my-issues" options={{ href: null }} />
      <Tabs.Screen name="chat" options={{ href: null }} />
      <Tabs.Screen name="more" options={{ href: null }} />
    </Tabs>
  );
}
