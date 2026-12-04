import { useState } from "react";
import { Linking, Text, View } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { APPROACH_LABELS, NO_REAL_CLIENT_DATA_NOTICE, TRAINING_DISCLAIMER } from "@psycoach/shared";
import { spacing } from "@psycoach/ui";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  ErrorState,
  Loading,
  Notice,
  Screen,
  t,
} from "@/components/ui";
import { api, API_URL } from "@/lib/client";
import { useQuery } from "@/lib/use-query";

export default function ScenarioDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery(async () => ({ s: await api.scenario(id), usage: await api.usage() }), [id]);
  const [ack, setAck] = useState(false);
  const [mode, setMode] = useState<"TEXT" | "VOICE">("TEXT");
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (q.loading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (q.error || !q.data)
    return (
      <Screen>
        <ErrorState message={q.error?.message ?? "Not found"} onRetry={q.reload} />
      </Screen>
    );
  const { s, usage } = q.data;
  const p = s.clientProfile;
  const voiceIncluded = usage.limits.monthlyVoiceMinutes > 0;
  const voiceAllowed = voiceIncluded && s.voiceEnabled;

  async function start() {
    setStarting(true);
    setError(null);
    try {
      const session = await api.createSession({
        scenarioId: s.id,
        interactionMode: mode,
        acknowledgedTrainingNotice: true,
      });
      router.replace(`/session/${session.id}`);
    } catch (e) {
      setError((e as Error).message);
      setStarting(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: s.title }} />
      <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "center" }}>
        <Avatar
          initials={p.avatar.initials}
          hue={p.avatar.hue}
          size={64}
          label={`Abstract avatar for fictional client ${p.name}`}
        />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={t.h1}>{s.title}</Text>
          <Text style={t.small}>
            {s.approaches.map((a) => APPROACH_LABELS[a]).join(", ")} · ~{s.estimatedDurationMinutes}{" "}
            min · {s.difficulty}
          </Text>
        </View>
      </View>
      <Card>
        <Text style={t.h2}>Briefing</Text>
        <Text style={t.body}>{s.briefing}</Text>
      </Card>
      <Card>
        <Badge label="Fictional client" tone="lavender" />
        <Text style={t.h2}>
          {p.name}, {p.age} ({p.pronouns})
        </Text>
        <Text style={t.body}>{p.occupation}</Text>
        <Text style={t.body}>{p.background}</Text>
        <Text style={t.small}>
          Communication style: {p.communicationStyle} · Presenting issue: {s.presentingIssue.label}
        </Text>
      </Card>
      <Card>
        <Text style={t.h2}>Learning objectives</Text>
        {s.learningObjectives.map((o) => (
          <View key={o.id} style={{ gap: 2, paddingVertical: 4 }}>
            <Text style={t.label}>{o.label}</Text>
            <Text style={t.small}>{o.description}</Text>
          </View>
        ))}
      </Card>
      {s.locked ? (
        <Card>
          <Notice title="Premium scenario">
            This scenario is part of PsychCoach Premium. Subscriptions are managed on the website.
          </Notice>
          <Button
            title="View plans on the web"
            variant="accent"
            onPress={() => Linking.openURL(`${API_URL}/pricing`)}
          />
        </Card>
      ) : (
        <Card style={{ gap: spacing.md }}>
          <Text style={t.h2}>Start a practice session</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button
              title="Text"
              variant={mode === "TEXT" ? "accent" : "secondary"}
              onPress={() => setMode("TEXT")}
              style={{ flex: 1 }}
            />
            <Button
              title={
                !s.voiceEnabled
                  ? "Voice (not available)"
                  : voiceIncluded
                    ? "Voice"
                    : "Voice (Premium)"
              }
              variant={mode === "VOICE" ? "accent" : "secondary"}
              disabled={!voiceAllowed}
              onPress={() => setMode("VOICE")}
              style={{ flex: 1 }}
            />
          </View>
          <Text style={t.small}>{TRAINING_DISCLAIMER}</Text>
          <Text style={t.small}>{NO_REAL_CLIENT_DATA_NOTICE}</Text>
          <Checkbox
            checked={ack}
            onChange={setAck}
            label="I understand this is a training simulation with a fictional client."
          />
          {error && <Notice tone="warning">{error}</Notice>}
          <Button title="Start session" onPress={start} loading={starting} disabled={!ack} />
        </Card>
      )}
    </Screen>
  );
}
