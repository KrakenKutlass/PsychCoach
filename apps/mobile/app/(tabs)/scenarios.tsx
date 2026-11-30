import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import {
  APPROACH_LABELS,
  DIFFICULTIES,
  THERAPEUTIC_APPROACHES,
  type ScenarioFilters,
} from "@psycoach/shared";
import { colors, minTouchTarget, radii } from "@psycoach/ui";
import { Empty, ErrorState, Loading, Screen, t } from "@/components/ui";
import { ScenarioRow } from "@/components/scenario-row";
import { api } from "@/lib/client";
import { useQuery } from "@/lib/use-query";

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        minHeight: minTouchTarget,
        justifyContent: "center",
        paddingHorizontal: 14,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: selected ? colors.lavender500 : colors.sand200,
        backgroundColor: selected ? colors.lavender100 : colors.white,
      }}
    >
      <Text style={{ color: colors.ink900, fontWeight: selected ? "700" : "500" }}>{label}</Text>
    </Pressable>
  );
}

export default function Scenarios() {
  const [filters, setFilters] = useState<ScenarioFilters>({});
  const q = useQuery(() => api.scenarios(filters), [JSON.stringify(filters)]);
  const toggle = <K extends keyof ScenarioFilters>(k: K, v: ScenarioFilters[K]) =>
    setFilters((f) => ({ ...f, [k]: f[k] === v ? undefined : v }));
  return (
    <Screen refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={q.reload} />}>
      <Text style={t.h1}>Scenario library</Text>
      <Text style={t.small}>All clients are fictional adults.</Text>
      <Text style={t.label}>Difficulty</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
      >
        {DIFFICULTIES.map((d) => (
          <Chip
            key={d}
            label={d[0]!.toUpperCase() + d.slice(1)}
            selected={filters.difficulty === d}
            onPress={() => toggle("difficulty", d)}
          />
        ))}
      </ScrollView>
      <Text style={t.label}>Approach</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
      >
        {THERAPEUTIC_APPROACHES.map((a) => (
          <Chip
            key={a}
            label={APPROACH_LABELS[a]}
            selected={filters.approach === a}
            onPress={() => toggle("approach", a)}
          />
        ))}
      </ScrollView>
      {q.loading && <Loading />}
      {q.error && <ErrorState message={q.error.message} onRetry={q.reload} />}
      {q.data && q.data.length === 0 && (
        <Empty title="No scenarios match" body="Try removing a filter." />
      )}
      <View style={{ gap: 12 }}>
        {q.data?.map((s) => (
          <ScenarioRow key={s.id} s={s} />
        ))}
      </View>
    </Screen>
  );
}
