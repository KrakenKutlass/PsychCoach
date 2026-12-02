import { Redirect } from "expo-router";
import { Loading, Screen } from "@/components/ui";
import { useAuth } from "@/lib/auth";

export default function Index() {
  const { status } = useAuth();
  if (status === "loading")
    return (
      <Screen>
        <Loading label="Starting PsychCoach" />
      </Screen>
    );
  return <Redirect href={status === "signedIn" ? "/(tabs)" : "/(auth)/sign-in"} />;
}
