import { RefreshControl, Text, View } from "react-native";
import { router } from "expo-router";
import { TRAINING_DISCLAIMER } from "@psycoach/shared";
import { colors, spacing } from "@psycoach/ui";
import { Badge, Button, Card, Empty, ErrorState, Loading, Screen, t } from "@/components/ui";
import { ScenarioRow } from "@/components/scenario-row";
import { api } from "@/lib/client";
import { useAuth } from "@/lib/auth";
import { useQuery } from "@/lib/use-query";

export default function Dashboard() {
  const { me } = useAuth();
  const q = useQuery(async () => {
    const [usage, sessions, scenarios, progress] = await Promise.all([
      api.usage(),
      api.sessions({ limit: 5 }),
      api.scenarios(),
      api.progress(),
    ]);
    return { usage, sessions, scenarios, progress };
  });
  const name = me?.user.displayName.split(" ")[0] ?? "there";
  return (
    <Screen refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={q.reload} />}>
      <View
        style={{ backgroundColor: colors.navy900, borderRadius: 20, padding: spacing.xl, gap: 6 }}
      >
        <Text style={{ color: colors.white, fontSize: 24, fontWeight: "700" }}>
          Welcome, {name}
        </Text>
        <Text style={{ color: colors.slate400 }}>
          Practise conversations with fictional clients, then reflect on evidence-linked feedback.
        </Text>
      </View>
      {q.loading && <Loading />}
      {q.error && <ErrorState message={q.error.message} onRetry={q.reload} />}
      {q.data &&
        (() => {
          const { usage, sessions, scenarios, progress } = q.data;
          const active = sessions.find((s) => s.status === "ACTIVE");
          const recommended = [...scenarios]
            .sort((a, b) => Number(a.locked) - Number(b.locked))
            .slice(0, 2);
          return (
            <>
              {progress.totals.sessionsStarted === 0 && (
                <Card>
                  <Text style={t.h2}>Your first session</Text>
                  <Text style={t.body}>
                    Choose a scenario, read the briefing, and hold a short conversation. Feedback is
                    generated when you end the session.
                  </Text>
                  <Text style={t.small}>{TRAINING_DISCLAIMER}</Text>
                </Card>
              )}
              {active && (
                <Card>
                  <Badge label="In progress" tone="teal" />
                  <Text style={t.h2}>{active.scenario.title}</Text>
                  <Text style={t.small}>{active.messageCount} messages so far</Text>
                  <Button
                    title="Continue session"
                    onPress={() => router.push(`/session/${active.id}`)}
                  />
                </Card>
              )}
              <Card>
                <Text style={t.h2}>Your plan: {usage.planName}</Text>
                <Text style={t.body}>
                  {usage.used.sessions} of {usage.limits.monthlySessions} sessions used this month ·{" "}
                  {usage.limits.reportDetail === "full" ? "detailed" : "basic"} feedback
                </Text>
                {usage.plan === "free" && (
                  <Text style={t.small}>Upgrades are managed on the PsychCoach website.</Text>
                )}
              </Card>
              <Text style={t.h2}>Recommended</Text>
              {recommended.map((s) => (
                <ScenarioRow key={s.id} s={s} />
              ))}
              <Text style={t.h2}>Recent sessions</Text>
              {sessions.length === 0 ? (
                <Empty title="No sessions yet" body="Your sessions and reports will appear here." />
              ) : (
                sessions.map((s) => (
                  <Button
                    key={s.id}
                    variant="secondary"
                    title={`${s.scenario.title} · ${s.status === "ACTIVE" ? "In progress" : "Completed"}`}
                    onPress={() =>
                      router.push(s.status === "ACTIVE" ? `/session/${s.id}` : `/report/${s.id}`)
                    }
                  />
                ))
              )}
              {progress.practiseNext.length > 0 && (
                <Card>
                  <Text style={t.h2}>Areas to practise next</Text>
                  {progress.practiseNext.map((p) => (
                    <Text key={p.key} style={t.body}>
                      • {p.label}
                    </Text>
                  ))}
                </Card>
              )}
            </>
          );
        })()}
    </Screen>
  );
}
