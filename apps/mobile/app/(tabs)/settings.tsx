import { useState } from "react";
import { Alert, Linking, Text, View } from "react-native";
import { CRISIS_SIGNPOST, TRAINING_DISCLAIMER } from "@psycoach/shared";
import { spacing } from "@psycoach/ui";
import { Button, Card, Notice, Screen, t } from "@/components/ui";
import { api, API_URL } from "@/lib/client";
import { useAuth } from "@/lib/auth";

const RETENTION = [30, 90, 180, 365] as const;

export default function Settings() {
  const { me, refresh, signOut } = useAuth();
  const [msg, setMsg] = useState<string | null>(null);
  const setRetention = async (days: (typeof RETENTION)[number]) => {
    await api.updateMe({ transcriptRetentionDays: days });
    await refresh();
    setMsg(`Transcripts will be deleted after ${days} days.`);
  };
  const deleteAll = () =>
    Alert.alert(
      "Delete all transcripts?",
      "This permanently deletes every session, transcript and report.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete all",
          style: "destructive",
          onPress: async () => {
            const r = await api.deleteAllSessions();
            setMsg(`Deleted ${r.deleted} session(s).`);
          },
        },
      ],
    );
  return (
    <Screen>
      <Text style={t.h1}>Settings</Text>
      {msg && <Notice>{msg}</Notice>}
      <Card>
        <Text style={t.h2}>Account</Text>
        <Text style={t.body}>{me?.user.displayName}</Text>
        {me?.user.isGuest ? (
          <Notice title="Guest account">
            You can't sign back in to a guest account after signing out. Create an account on the
            website to keep your history.
          </Notice>
        ) : (
          <Text style={t.small}>{me?.user.email}</Text>
        )}
      </Card>
      <Card style={{ gap: spacing.md }}>
        <Text style={t.h2}>Privacy &amp; data</Text>
        <Text style={t.small}>
          Raw audio is never stored. Automatically delete transcripts after:
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {RETENTION.filter((d) => d <= (me?.retentionPolicy.maxDays ?? 365)).map((d) => (
            <Button
              key={d}
              title={`${d} days`}
              variant={me?.profile.transcriptRetentionDays === d ? "accent" : "secondary"}
              onPress={() => setRetention(d)}
              style={{ flexGrow: 1 }}
            />
          ))}
        </View>
        <Button title="Delete all transcripts" variant="secondary" onPress={deleteAll} />
        <Button
          title="Export data / delete account (web)"
          variant="ghost"
          onPress={() => Linking.openURL(`${API_URL}/settings`)}
          accessibilityHint="Opens the PsychCoach website"
        />
      </Card>
      <Card>
        <Text style={t.h2}>Subscription</Text>
        <Text style={t.small}>
          Plans are managed on the PsychCoach website. Your plan applies on both web and Android.
        </Text>
        <Button
          title="Open billing on the web"
          variant="secondary"
          onPress={() => Linking.openURL(`${API_URL}/billing`)}
        />
      </Card>
      <Card>
        <Text style={t.small}>{TRAINING_DISCLAIMER}</Text>
        <Text style={t.small}>{CRISIS_SIGNPOST}</Text>
        <Button
          title="Privacy & AI disclosure"
          variant="ghost"
          onPress={() => Linking.openURL(`${API_URL}/privacy`)}
        />
      </Card>
      <Button title="Sign out" variant="secondary" onPress={signOut} />
      <Text style={t.small}>Server: {API_URL}</Text>
    </Screen>
  );
}
