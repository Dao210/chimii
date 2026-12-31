import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { router } from "expo-router";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { useWorkspaceStore } from "@/data/workspace-store";
import { getToken } from "@/data/secure-storage";
import { hanziPath } from "@chimii/core/paths/apps";

// Keep the exact canvas, lesson numbering, review rules and child controls
// of HanziPage. Native navigation owns workspace switching and account access.
export default function Hanzi() {
  const slug = useWorkspaceStore((s) => s.currentWorkspaceSlug);
  const [token, setToken] = useState<string | null>(null);
  const [attempt, retry] = useState(0);
  const [failed, fail] = useState(false);
  useEffect(() => {
    let live = true;
    fail(false);
    getToken()
      .then((v) => {
        if (live) {
          setToken(v);
          fail(!v);
        }
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [attempt]);
  const origin = useMemo(() => {
    try {
      const u = new URL(
        process.env.EXPO_PUBLIC_WEB_URL ||
          process.env.EXPO_PUBLIC_API_URL ||
          "",
      );
      if (
        u.username ||
        u.password ||
        !(u.protocol === "https:" || (__DEV__ && u.protocol === "http:"))
      )
        return null;
      return u.origin;
    } catch {
      return null;
    }
  }, []);
  const source = useMemo(
    () =>
      origin && slug && token
        ? {
            uri: origin + "/api/hanzi/mobile",
            headers: {
              Authorization: "Bearer " + token,
              "X-Workspace-Slug": slug,
              "X-Client-Platform": "mobile",
            },
          }
        : null,
    [origin, slug, token],
  );
  if (!slug) return null;
  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-background">
      <View className="flex-row items-center justify-between px-3 py-1">
        <Button variant="ghost" onPress={() => router.push(`/${slug}/account`)}>
          <Text>家庭与账户</Text>
        </Button>
        <Text className="font-semibold">趣味拼字</Text>
        <Button
          variant="ghost"
          disabled={!origin}
          onPress={() => {
            if (origin) void Linking.openURL(origin + hanziPath(slug));
          }}
        >
          <Text>浏览器打开</Text>
        </Button>
      </View>
      {!origin || failed ? (
        <View className="p-5 gap-4">
          <Text>趣味拼字暂时无法载入，请检查网络和网页服务。</Text>
          <Button onPress={() => retry((i) => i + 1)}>
            <Text>重试</Text>
          </Button>
        </View>
      ) : !source ? (
        <ActivityIndicator />
      ) : (
        <WebView
          key={slug + attempt}
          source={source}
          incognito
          sharedCookiesEnabled={false}
          thirdPartyCookiesEnabled={false}
          allowFileAccess={false}
          setSupportMultipleWindows={false}
          originWhitelist={[origin]}
          onShouldStartLoadWithRequest={(request) =>
            request.url.startsWith(origin + "/") ||
            request.url === "about:blank"
          }
          onError={() => fail(true)}
          onHttpError={(e) => {
            if (e.nativeEvent.url === source.uri) fail(true);
          }}
          startInLoadingState
          renderLoading={() => <ActivityIndicator />}
        />
      )}
    </SafeAreaView>
  );
}
