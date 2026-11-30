import { Pressable, RefreshControl, Text, View } from "react-native";
import { router } from "expo-router";
import { spacing } from "@psycoach/ui";
import { Badge, Card, Empty, ErrorState, Loading, Screen, t } from "@/components/ui";
import { api } from "@/lib/client";
import { useQuery } from "@/lib/use-query";

export default function History() {
  const q = useQuery(() => api.sessions({ limit: 100 }));
  return (
    <Screen refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={q.reload} />}>
      <Text style={t.h1}>Session history</Text>
      {q.loading && <Loading />}
      {q.error && <ErrorState message={q.error.message} onRetry={q.reload} />}
      {q.data?.length === 0 && (
        <Empty
          title="No sessions yet"
          body="Completed sessions, transcripts and feedback appear here."
        />
      )}
      {q.data?.map((s) => {
        const date = new Date(s.startedAt).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
        });
        const mins = s.durationSeconds
          ? `${Math.max(1, Math.round(s.durationSeconds / 60))} min`
          : "—";
        return (
          <Pressable
            key={s.id}
            accessibilityRole="button"
            accessibilityLabel={`${s.scenario.title}, ${date}, ${s.status === "ACTIVE" ? "in progress" : "completed"}`}
            onPress={() =>
              router.push(s.status === "ACTIVE" ? `/session/${s.id}` : `/report/${s.id}`)
            }
          >
            <Card>
              <View
                style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.sm }}
              >
                <Text style={[t.h2, { flex: 1 }]}>{s.scenario.title}</Text>
                <Badge
                  label={s.status === "ACTIVE" ? "In progress" : "Completed"}
                  tone={s.status === "ACTIVE" ? "amber" : "teal"}
                />
              </View>
              <Text style={t.small}>
                {date} · {mins} · {s.interactionMode === "VOICE" ? "Voice" : "Text"} ·{" "}
                {s.messageCount} messages
              </Text>
            </Card>
          </Pressable>
        );
      })}
    </Screen>
  );
}
