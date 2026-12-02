import { useState } from "react";
import { Text } from "react-native";
import { Link } from "expo-router";
import { NO_REAL_CLIENT_DATA_NOTICE } from "@psycoach/shared";
import { Button, Checkbox, Field, Notice, Screen, t } from "@/components/ui";
import { useAuth } from "@/lib/auth";

export default function Register() {
  const { signUp } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [over18, setOver18] = useState(false);
  const [ack, setAck] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    if (!over18) return setError("PsychCoach is for adults. Please confirm you are 18 or over.");
    if (!ack) return setError("Please confirm you understand PsychCoach is a training simulation.");
    if (password.length < 10) return setError("Use a password of at least 10 characters.");
    setLoading(true);
    setError(null);
    try {
      await signUp(name.trim(), email.trim(), password);
    } catch (e) {
      setError((e as Error).message);
    }
    setLoading(false);
  }

  return (
    <Screen>
      <Text style={[t.h1, { marginTop: 32 }]}>Create your account</Text>
      {error && <Notice tone="warning">{error}</Notice>}
      <Field label="Display name" value={name} onChangeText={setName} maxLength={60} />
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
      />
      <Field
        label="Password (at least 10 characters)"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
      />
      <Checkbox checked={over18} onChange={setOver18} label="I confirm I am 18 or over." />
      <Checkbox
        checked={ack}
        onChange={setAck}
        label={`I understand PsychCoach is an educational simulation, not therapy or supervision. ${NO_REAL_CLIENT_DATA_NOTICE}`}
      />
      <Button
        title="Create account"
        onPress={submit}
        loading={loading}
        disabled={!name || !email || !password}
      />
      <Link href="/(auth)/sign-in" asChild>
        <Button title="I already have an account" variant="ghost" />
      </Link>
    </Screen>
  );
}
