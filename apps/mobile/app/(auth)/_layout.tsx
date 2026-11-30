import { Redirect, Stack } from "expo-router";
import { colors } from "@psycoach/ui";
import { useAuth } from "@/lib/auth";

export default function AuthLayout() {
  const { status } = useAuth();
  if (status === "signedIn") return <Redirect href="/(tabs)" />;
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.sand50 } }}
    />
  );
}
