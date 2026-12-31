import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { normalizeLoginPhone } from "@chimii/core/auth/contact";
import { api } from "@/data/api";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { Button } from "@/components/ui/button";
import { ChimiiLogo } from "@/components/brand/chimii-logo";
import { useAuthStore } from "@/data/auth-store";
import { mapAuthError } from "@/lib/auth-error";

export default function Login() {
  const sendCode = useAuthStore((s) => s.sendCode);
  const { data: config } = useQuery({
    queryKey: ["auth", "config"],
    queryFn: ({ signal }) => api.getConfig({ signal }),
    staleTime: 60_000,
  });
  const [useEmail, setUseEmail] = useState(false);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const smsEnabled = !config || config.sms_login_enabled === true;
  const byPhone = smsEnabled && !useEmail;
  const input = byPhone ? phone : email;
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async () => {
    if (submitting || !input.trim()) return;
    const value = byPhone ? normalizeLoginPhone(phone) : email.trim();
    if (!value) {
      setError("Enter a valid 11-digit mainland China mobile number.");
      return;
    }
    void Haptics.selectionAsync();
    setSubmitting(true);
    setError(null);
    try {
      await sendCode(byPhone ? { phone: value } : { email: value });
      router.push("/verify");
    } catch (err) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError(mapAuthError(err, "Couldn't send the code. Try again."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerClassName="grow justify-center px-6 py-6 gap-6"
          keyboardShouldPersistTaps="handled"
        >
          <View className="items-center gap-3">
            <ChimiiLogo size={32} />
            <View className="gap-1 items-center">
              <Text className="text-2xl font-semibold text-foreground">
                Sign in to Chimii
              </Text>
              <Text className="text-sm text-muted-foreground text-center">
                {byPhone
                  ? config?.allow_signup === false
                    ? "Enter your registered mobile number for a 6-digit text code."
                    : "We’ll text you a 6-digit code. New numbers create an account after verification."
                  : "Enter your email and we’ll send you a verification code."}
              </Text>
            </View>
          </View>

          <View className="gap-3">
            <TextField
              autoCapitalize="none"
              key={byPhone ? "phone" : "email"}
              autoComplete={byPhone ? "tel" : "email"}
              autoFocus
              keyboardType={byPhone ? "phone-pad" : "email-address"}
              accessibilityLabel={byPhone ? "Mobile number (+86)" : "Email"}
              placeholder={byPhone ? "Mainland China mobile number (+86)" : "you@example.com"}
              value={input}
              onChangeText={(value) => {
                if (byPhone) setPhone(value);
                else setEmail(value);
                setError(null);
              }}
              onSubmitEditing={onSubmit}
              returnKeyType="send"
              editable={!submitting}
              invalid={!!error}
            />
            {error ? (
              <Text className="text-sm text-destructive">{error}</Text>
            ) : null}
          </View>

          <Button
            size="lg"
            disabled={submitting || !input.trim()}
            onPress={onSubmit}
          >
            <Text>{submitting ? "Sending..." : "Send code"}</Text>
          </Button>
          {smsEnabled && (
            <Button
              variant="ghost"
              disabled={submitting}
              onPress={() => {
                setUseEmail(!useEmail);
                setError(null);
              }}
            >
              <Text>{byPhone ? "Use email" : "Use phone"}</Text>
            </Button>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
