import { useState } from "react";
import { Image, KeyboardAvoidingView, Platform, Text, View } from "react-native";
import { Link } from "expo-router";
import logoMark from "../../assets/logo-mark.png";
import { TRAINING_DISCLAIMER } from "@psycoach/shared";
import { colors, spacing } from "@psycoach/ui";
import { Button, Card, Checkbox, Field, Notice, Screen, t } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/client";

export default function SignIn() {
  const { signIn, signInAsGuest } = useAuth();
  const [guestOver18, setGuestOver18] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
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

  async function guest() {
    setGuestLoading(true);
    setError(null);
    try {
      await signInAsGuest();
    } catch (e) {
      setError((e as Error).message);
    }
    setGuestLoading(false);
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
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Image
              source={logoMark}
              style={{ width: 52, height: 52 }}
              accessibilityIgnoresInvertColors
              accessible={false}
            />
            <Text
              accessibilityRole="header"
              style={{ color: colors.white, fontSize: 30, fontWeight: "700" }}
            >
              Psych<Text style={{ color: colors.teal500 }}>Coach</Text>
            </Text>
          </View>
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
        <Card>
          <Text style={t.h2}>Just want to try it?</Text>
          <Text style={t.small}>
            Continue as a guest on the Free plan. Guest data is removed after a few days of
            inactivity; create an account to keep it.
          </Text>
          <Checkbox
            checked={guestOver18}
            onChange={setGuestOver18}
            label="I confirm I am 18 or over and understand this is a training simulation."
          />
          <Button
            title="Continue as guest"
            variant="secondary"
            onPress={guest}
            loading={guestLoading}
            disabled={!guestOver18}
          />
        </Card>
        <Text style={t.small}>{TRAINING_DISCLAIMER}</Text>
      </Screen>
    </KeyboardAvoidingView>
  );
}
