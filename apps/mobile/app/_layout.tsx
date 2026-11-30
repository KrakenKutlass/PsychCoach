import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { colors } from "@psycoach/ui";
import { AuthProvider } from "@/lib/auth";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.navy900 },
            headerTintColor: colors.white,
            headerTitleStyle: { fontWeight: "700" },
            contentStyle: { backgroundColor: colors.sand50 },
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="scenario/[id]" options={{ title: "Scenario" }} />
          <Stack.Screen name="session/[id]" options={{ title: "Practice session" }} />
          <Stack.Screen name="report/[id]" options={{ title: "Session report" }} />
        </Stack>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
