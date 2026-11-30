import { useState } from "react";
import { KeyboardAvoidingView, Platform, Text, View } from "react-native";
import { Link } from "expo-router";
import { TRAINING_DISCLAIMER } from "@psycoach/shared";
import { colors, spacing } from "@psycoach/ui";
import { Button, Field, Notice, Screen, t } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/client";

export default function SignIn() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    setLoading(true);
    setError(null);
    try {
      await signIn(email.trim(), password);
    } catch (e) {
      setError(
        (e as Error).message === "Sign-in failed."
          ? "Email or password is incorrect."
          : (e as Error).message,
      );
    }
    setLoading(false);
  }

  async function forgot() {
    if (!email.trim()) return setError("Enter your email first, then tap “Forgot password”.");
    await api.requestPasswordReset(email.trim()).catch(() => undefined);
    setInfo("If an account exists for that email, we've sent a reset link.");
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Screen>
        <View
          style={{
            backgroundColor: colors.navy900,
            borderRadius: 24,
            padding: spacing.xl,
            gap: spacing.sm,
            marginTop: spacing.xxl,
          }}
        >
          <Text style={{ color: colors.white, fontSize: 30, fontWeight: "700" }}>PsyCoach</Text>
          <Text style={{ color: colors.slate400, fontSize: 15 }}>
            Practise therapeutic conversations with fictional clients.
          </Text>
        </View>
        <Text style={t.h1}>Sign in</Text>
        {error && <Notice tone="warning">{error}</Notice>}
        {info && <Notice>{info}</Notice>}
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
        />
        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="password"
          textContentType="password"
        />
        <Button title="Sign in" onPress={submit} loading={loading} disabled={!email || !password} />
        <Button title="Forgot password" variant="ghost" onPress={forgot} />
        <Link href="/(auth)/register" asChild>
          <Button title="Create an account" variant="secondary" />
        </Link>
        <Text style={t.small}>{TRAINING_DISCLAIMER}</Text>
      </Screen>
    </KeyboardAvoidingView>
  );
}
