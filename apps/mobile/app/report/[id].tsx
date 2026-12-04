import { useEffect, useState } from "react";
import { Alert, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  INDICATOR_LABELS,
  STANCE_WORDS,
  type AssessmentResponse,
  type SessionDetailDTO,
} from "@psycoach/shared";
import { colors, indicatorColors, radii, spacing } from "@psycoach/ui";
import { Badge, Button, Card, ErrorState, Loading, Notice, Screen, t } from "@/components/ui";
import { api } from "@/lib/client";
import { ClientReply } from "@/components/client-reply";

export default function Report() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [session, setSession] = useState<SessionDetailDTO | null>(null);
  const [a, setA] = useState<AssessmentResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let delay = 1500;
    const poll = async () => {
      try {
        const res = await api.assessment(id);
        if (cancelled) return;
        setA(res);
        if (res.status === "PENDING" || res.status === "RUNNING")
          timer = setTimeout(poll, (delay = Math.min(delay * 1.5, 8000)));
      } catch (e) {
        if (!cancelled) timer = setTimeout(poll, 5000);
        setError((e as Error).message);
      }
    };
    api
      .session(id)
      .then(setSession)
      .catch((e: Error) => setError(e.message));
    void poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id]);

  if (!session && error)
    return (
      <Screen>
        <ErrorState message={error} />
      </Screen>
    );
  if (!session)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  const r = a?.report;
  return (
    <Screen>
      <Text style={t.h1}>{session.scenario.title}</Text>
      {session.endReason === "CLIENT_LEFT" && (
        <Notice title={`${session.client.name} ended the session early`}>
          The working relationship became strained and they chose to leave. This happens in real
          practice too. The turning points and feedback below show where things shifted.
        </Notice>
      )}
      <Button
        title="Try this scenario again"
        variant="secondary"
        onPress={() => router.push(`/scenario/${session.scenario.slug}`)}
      />
      {session.debrief &&
        session.debrief.timeline.some((p) => p.stance !== "settled" || p.repaired) && (
          <Card>
            <Text style={t.h2}>Turning points</Text>
            <Text style={t.small}>
              How {session.client.name} responded (simulation, not a measurement)
            </Text>
            {session.debrief.timeline
              .filter((p, i, all) => p.repaired || p.stance !== all[i - 1]?.stance)
              .map((p) => (
                <Text key={p.turn} style={t.body}>
                  After message #{p.sequenceNumber ?? p.turn}: {session.client.name}{" "}
                  {p.repaired
                    ? "eased after your repair attempt"
                    : `seemed ${STANCE_WORDS[p.stance]}`}
                </Text>
              ))}
          </Card>
        )}
      <Text style={t.small}>
        {new Date(session.startedAt).toLocaleString("en-GB")} · {session.messages.length} messages
      </Text>
      {!a || a.status === "PENDING" || a.status === "RUNNING" ? (
        <Card>
          <Loading label="Preparing feedback" />
          <Text style={[t.body, { textAlign: "center" }]}>Preparing your reflective feedback…</Text>
        </Card>
      ) : a.status === "SKIPPED" ? (
        <Card>
          <Notice>Feedback is switched off for this scenario, so there is no report.</Notice>
        </Card>
      ) : a.status === "FAILED" || !r ? (
        <Card>
          <Notice tone="warning">{a.error ?? "Feedback couldn't be generated."}</Notice>
          <Button
            title="Try again"
            onPress={async () => {
              await api.retryAssessment(id);
              setA({ ...a, status: "PENDING" });
            }}
          />
        </Card>
      ) : (
        <>
          <Card>
            <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
              {r.generatedBy.mock ? (
                <Badge label="Demo feedback · rule-based" tone="lavender" />
              ) : (
                <Badge label="AI-generated · quotes verified" tone="teal" />
              )}
              <Badge label={`Evidence: ${r.evidenceSufficiency}`} />
            </View>
            <Text style={t.body}>{r.summary}</Text>
            {a.detail === "basic" && (
              <Notice tone="demo">
                Basic feedback. Premium adds all dimensions, more evidence and alternatives.
              </Notice>
            )}
          </Card>
          {r.dimensions.map((d) => {
            const c = indicatorColors[d.indicator]!;
            return (
              <Card key={d.key}>
                <Text style={t.h2}>{d.label}</Text>
                <Text
                  style={{
                    alignSelf: "flex-start",
                    color: c.fg,
                    backgroundColor: c.bg,
                    borderRadius: radii.pill,
                    paddingHorizontal: 10,
                    paddingVertical: 3,
                    fontWeight: "700",
                    fontSize: 12,
                  }}
                >
                  {INDICATOR_LABELS[d.indicator]}
                </Text>
                <Text style={t.label}>Observed</Text>
                {d.observed.map((o) => (
                  <Text key={o} style={t.small}>
                    • {o}
                  </Text>
                ))}
                {d.evidence.map((e, i) => (
                  <View
                    key={`${e.messageId}-${i}`}
                    style={{
                      borderLeftWidth: 3,
                      borderLeftColor: e.kind === "opportunity" ? colors.amber600 : colors.teal600,
                      backgroundColor: colors.sand100,
                      padding: spacing.sm,
                      borderRadius: 6,
                    }}
                  >
                    <Text style={[t.body, { fontStyle: "italic" }]}>“{e.quote}”</Text>
                    <Text style={t.small}>
                      Message #{e.sequenceNumber}
                      {e.note ? ` · ${e.note}` : ""}
                    </Text>
                  </View>
                ))}
                {d.strengths.map((s) => (
                  <Text key={s} style={t.body}>
                    ✓ {s}
                  </Text>
                ))}
                {d.opportunities.map((s) => (
                  <Text key={s} style={t.body}>
                    → {s}
                  </Text>
                ))}
                <Text style={[t.small, { color: colors.ink700 }]}>
                  Practice objective: {d.practiceObjective}
                </Text>
              </Card>
            );
          })}
          <Card>
            <Text style={t.small}>{r.disclaimer}</Text>
          </Card>
        </>
      )}
      <Card>
        <Text style={t.h2}>Transcript</Text>
        {session.messages.map((m) => (
          <View key={m.id} style={{ gap: 2, paddingVertical: 4 }}>
            <Text style={[t.small, { fontWeight: "700" }]}>
              #{m.sequenceNumber} · {m.speaker === "STUDENT" ? "You" : session.client.name}
            </Text>
            {m.speaker === "CLIENT" ? (
              <ClientReply text={m.content} />
            ) : (
              <Text style={t.body}>{m.content}</Text>
            )}
          </View>
        ))}
      </Card>
      <Button
        title="Delete this session"
        variant="secondary"
        onPress={() =>
          Alert.alert(
            "Delete session?",
            "The transcript and feedback will be permanently deleted.",
            [
              { text: "Cancel", style: "cancel" },
              {
                text: "Delete",
                style: "destructive",
                onPress: async () => {
                  await api.deleteSession(id);
                  router.replace("/(tabs)/history");
                },
              },
            ],
          )
        }
      />
    </Screen>
  );
}
