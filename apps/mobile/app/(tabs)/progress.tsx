import { RefreshControl, Text, View } from "react-native";
import { INDICATOR_LABELS } from "@psycoach/shared";
import { colors, indicatorColors, radii, spacing } from "@psycoach/ui";
import { Card, Empty, ErrorState, Loading, Notice, Screen, t } from "@/components/ui";
import { api } from "@/lib/client";
import { useQuery } from "@/lib/use-query";

export default function Progress() {
  const q = useQuery(() => api.progress());
  const p = q.data;
  const max = Math.max(1, ...(p?.weeklyActivity.map((w) => w.sessions) ?? [1]));
  return (
    <Screen refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={q.reload} />}>
      <Text style={t.h1}>Progress</Text>
      {q.loading && <Loading />}
      {q.error && <ErrorState message={q.error.message} onRetry={q.reload} />}
      {p && (
        <>
          <Text style={t.small}>{p.disclaimer}</Text>
          {p.totals.sessionsStarted === 0 ? (
            <Empty title="Nothing yet" body="Complete a session to see your activity here." />
          ) : (
            <>
              <View style={{ flexDirection: "row", gap: spacing.md }}>
                {[
                  ["Completed", p.totals.sessionsCompleted],
                  ["Minutes", p.totals.practiceMinutes],
                  ["Scenarios", p.totals.scenariosTried],
                ].map(([k, v]) => (
                  <Card key={k} style={{ flex: 1 }}>
                    <Text style={t.small}>{k}</Text>
                    <Text style={{ fontSize: 26, fontWeight: "700" }}>{v}</Text>
                  </Card>
                ))}
              </View>
              <Card>
                <Text style={t.h2}>Sessions per week</Text>
                <View
                  accessible
                  accessibilityLabel={`Sessions per week: ${p.weeklyActivity.map((w) => w.sessions).join(", ")}`}
                  style={{ flexDirection: "row", alignItems: "flex-end", gap: 2, height: 110 }}
                >
                  {p.weeklyActivity.map((w) => (
                    <View
                      key={w.weekStart}
                      style={{
                        flex: 1,
                        alignItems: "center",
                        justifyContent: "flex-end",
                        height: "100%",
                      }}
                    >
                      <View
                        style={{
                          width: "70%",
                          height: `${(w.sessions / max) * 100}%`,
                          minHeight: w.sessions ? 4 : 0,
                          backgroundColor: "#6f62bd",
                          borderTopLeftRadius: 4,
                          borderTopRightRadius: 4,
                        }}
                      />
                    </View>
                  ))}
                </View>
                <Text style={t.small}>Last 8 weeks</Text>
              </Card>
              <Card>
                <Text style={t.h2}>Reflective indicators</Text>
                {!p.trendsAvailable && (
                  <Notice tone="demo">Trends across sessions are part of Premium.</Notice>
                )}
                {p.dimensions
                  .filter((d) => d.latest)
                  .map((d) => {
                    const c = indicatorColors[d.latest!]!;
                    return (
                      <View
                        key={d.key}
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          alignItems: "center",
                          paddingVertical: 8,
                          borderBottomWidth: 1,
                          borderBottomColor: colors.sand100,
                          gap: 8,
                        }}
                      >
                        <Text style={[t.body, { flex: 1 }]}>{d.label}</Text>
                        <Text
                          style={{
                            color: c.fg,
                            backgroundColor: c.bg,
                            borderRadius: radii.pill,
                            paddingHorizontal: 10,
                            paddingVertical: 3,
                            fontSize: 12,
                            fontWeight: "700",
                          }}
                        >
                          {INDICATOR_LABELS[d.latest!]}
                        </Text>
                      </View>
                    );
                  })}
              </Card>
            </>
          )}
        </>
      )}
    </Screen>
  );
}
