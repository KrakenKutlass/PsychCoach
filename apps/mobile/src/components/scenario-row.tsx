import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { APPROACH_LABELS, type ScenarioSummaryDTO } from "@psycoach/shared";
import { spacing } from "@psycoach/ui";
import { Avatar, Badge, Card, t } from "./ui";

const DIFF = {
  beginner: ["Beginner", "teal"],
  intermediate: ["Intermediate", "blue"],
  advanced: ["Advanced", "lavender"],
} as const;

export function ScenarioRow({ s }: { s: ScenarioSummaryDTO }) {
  const [label, tone] = DIFF[s.difficulty];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${s.title}. ${label}.${s.locked ? " Premium." : ""} Fictional client ${s.clientProfile.name}, ${s.clientProfile.age}.`}
      onPress={() => router.push(`/scenario/${s.slug}`)}
    >
      <Card>
        <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "center" }}>
          <Avatar initials={s.clientProfile.avatar.initials} hue={s.clientProfile.avatar.hue} />
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
              <Badge label={label} tone={tone} />
              {s.locked && <Badge label="Premium" />}
            </View>
            <Text style={t.h2}>{s.title}</Text>
            <Text style={t.small}>
              {s.clientProfile.name}, {s.clientProfile.age} · fictional · ~
              {s.estimatedDurationMinutes} min
            </Text>
          </View>
        </View>
        <Text style={t.body}>{s.summary}</Text>
        <Text style={t.small}>
          {s.approaches.map((a) => APPROACH_LABELS[a]).join(", ")} · {s.presentingIssue.label}
        </Text>
      </Card>
    </Pressable>
  );
}
