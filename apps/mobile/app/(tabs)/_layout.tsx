import { Redirect, Tabs } from "expo-router";
import { Text, type ColorValue } from "react-native";
import { colors } from "@psycoach/ui";
import { useAuth } from "@/lib/auth";

const icon =
  (glyph: string) =>
  ({ color }: { color: ColorValue }) => (
    <Text style={{ color, fontSize: 18 }} accessible={false}>
      {glyph}
    </Text>
  );

export default function TabsLayout() {
  const { status } = useAuth();
  if (status === "signedOut") return <Redirect href="/(auth)/sign-in" />;
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.navy900 },
        headerTintColor: colors.white,
        tabBarActiveTintColor: colors.lavender500,
        tabBarInactiveTintColor: colors.slate500,
        tabBarStyle: { minHeight: 60, paddingBottom: 6 },
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: "Home", tabBarIcon: icon("⌂"), tabBarAccessibilityLabel: "Dashboard" }}
      />
      <Tabs.Screen name="scenarios" options={{ title: "Scenarios", tabBarIcon: icon("▤") }} />
      <Tabs.Screen name="history" options={{ title: "History", tabBarIcon: icon("◷") }} />
      <Tabs.Screen name="progress" options={{ title: "Progress", tabBarIcon: icon("↗") }} />
      <Tabs.Screen name="settings" options={{ title: "Settings", tabBarIcon: icon("⚙") }} />
    </Tabs>
  );
}
