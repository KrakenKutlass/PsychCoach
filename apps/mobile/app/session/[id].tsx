import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import NetInfo from "@react-native-community/netinfo";
import { AudioModule } from "expo-audio";
import {
  MAX_MESSAGE_LENGTH,
  type ClientSignal,
  type MessageDTO,
  type SessionDetailDTO,
} from "@psycoach/shared";
import { colors, fontSizes, minTouchTarget, radii, spacing } from "@psycoach/ui";
import {
  Avatar,
  Badge,
  Button,
  Card,
  ErrorState,
  Loading,
  Notice,
  OfflineBanner,
  t,
} from "@/components/ui";
import { ClientReply } from "@/components/client-reply";
import { api } from "@/lib/client";
import { newClientMessageId } from "@/lib/api";

type Local = MessageDTO & { clientMessageId?: string; pending?: boolean; failed?: string };

function VoiceNotice({ sessionId }: { sessionId: string }) {
  const [state, setState] = useState<"idle" | "explain" | "denied" | "checking" | "result">("idle");
  const [message, setMessage] = useState("");
  async function enable() {
    setState("checking");
    const perm = await AudioModule.requestRecordingPermissionsAsync();
    if (!perm.granted) return setState("denied");
    const res = await api
      .voiceSession(sessionId)
      .catch((e: Error) => ({ available: false as const, message: e.message }));
    setMessage(
      res.available
        ? "Voice credentials are available, but live voice streaming is not yet implemented in this Android build. Please continue by text, or use voice in the web app."
        : res.message,
    );
    setState("result");
  }
  return (
    <View
      style={{
        padding: spacing.md,
        gap: spacing.sm,
        backgroundColor: colors.white,
        borderBottomWidth: 1,
        borderColor: colors.sand200,
      }}
    >
      {state === "idle" && (
        <Button title="Set up voice" variant="secondary" onPress={() => setState("explain")} />
      )}
      {state === "explain" && (
        <>
          <Notice title="Microphone permission">
            PsychCoach will ask for microphone access for voice practice. Audio is processed by a
            third-party AI provider in real time and is never recorded by PsychCoach. Text mode is
            always available.
          </Notice>
          <Button title="Allow microphone" onPress={enable} />
        </>
      )}
      {state === "checking" && <Loading label="Checking voice availability" />}
      {state === "denied" && (
        <Notice tone="warning" title="Microphone blocked">
          Enable microphone access for PsychCoach in Android Settings › Apps › PsychCoach ›
          Permissions. You can continue by text.
        </Notice>
      )}
      {state === "result" && <Notice title="Voice">{message}</Notice>}
    </View>
  );
}

export default function SessionRoom() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [session, setSession] = useState<SessionDetailDTO | null>(null);
  const [messages, setMessages] = useState<Local[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [clientLeft, setClientLeft] = useState(false);
  const [guided, setGuided] = useState(false);
  const [signal, setSignal] = useState<ClientSignal | null>(null);
  const [draft, setDraft] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [ending, setEnding] = useState(false);
  const listRef = useRef<FlatList<Local>>(null);

  /** Loads (or recovers after reconnecting) the authoritative transcript, keeping unsent local messages. */
  const load = useCallback(async () => {
    try {
      const s = await api.session(id);
      if (s.status !== "ACTIVE") return router.replace(`/report/${id}`);
      setSession(s);
      setSignal(s.clientSignal);
      setMessages((prev) => [...s.messages, ...prev.filter((m) => m.failed)]);
      setLoadError(null);
    } catch (e) {
      setLoadError((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    void load();
    const netSub = NetInfo.addEventListener((st) => st.isConnected && void load());
    const appSub = AppState.addEventListener("change", (st) => st === "active" && void load());
    return () => {
      netSub();
      appSub.remove();
    };
  }, [load]);

  async function deliver(content: string, clientMessageId: string) {
    setWaiting(true);
    try {
      const res = await api.sendMessage(id, content, clientMessageId);
      setMessages((prev) => [
        ...prev.filter((m) => m.clientMessageId !== clientMessageId),
        res.studentMessage,
        res.clientMessage,
      ]);
      if (res.clientSignal) setSignal(res.clientSignal);
      if (res.sessionEnded) setClientLeft(true);
    } catch (e) {
      setMessages((prev) =>
        prev.map((m) =>
          m.clientMessageId === clientMessageId
            ? { ...m, pending: false, failed: (e as Error).message }
            : m,
        ),
      );
    } finally {
      setWaiting(false);
    }
  }

  function send() {
    const content = draft.trim();
    if (!content || waiting) return;
    const cid = newClientMessageId();
    setMessages((prev) => [
      ...prev,
      {
        id: `local-${cid}`,
        clientMessageId: cid,
        speaker: "STUDENT",
        content,
        sequenceNumber: (prev.at(-1)?.sequenceNumber ?? 0) + 1,
        createdAt: new Date().toISOString(),
        pending: true,
      },
    ]);
    setDraft("");
    void deliver(content, cid);
  }

  function confirmEnd() {
    Alert.alert(
      "End this session?",
      "You won't be able to send more messages. PsychCoach will prepare reflective feedback.",
      [
        { text: "Keep talking", style: "cancel" },
        {
          text: "End session",
          onPress: async () => {
            setEnding(true);
            try {
              await api.completeSession(id);
              router.replace(`/report/${id}`);
            } catch (e) {
              setEnding(false);
              Alert.alert("Couldn't end the session", (e as Error).message);
            }
          },
        },
      ],
    );
  }

  if (loadError && !session)
    return (
      <View style={{ flex: 1, padding: spacing.lg }}>
        <ErrorState message={loadError} onRetry={load} />
      </View>
    );
  if (!session) return <Loading label="Loading session" />;
  const used = messages.filter((m) => m.speaker === "STUDENT" && !m.failed).length;
  const atLimit = used >= session.limits.maxStudentMessages || clientLeft;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.sand50 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={80}
    >
      <Stack.Screen
        options={{
          title: `${session.client.name}, ${session.client.age}`,
          headerRight: () => (
            <Button
              title="End"
              variant="ghost"
              onPress={confirmEnd}
              loading={ending}
              style={{ minHeight: 40 }}
            />
          ),
        }}
      />
      <OfflineBanner />
      <View
        style={{
          flexDirection: "row",
          gap: 8,
          padding: spacing.md,
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        <Badge label="Fictional client" tone="lavender" />
        {session.simulator.mock && <Badge label="Demo simulator" />}
        <Badge label={`${used}/${session.limits.maxStudentMessages} messages`} />
        {session.guidedAvailable && (
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: guided }}
            accessibilityLabel={`Guided practice: show how ${session.client.name} seems`}
            onPress={() => setGuided((g) => !g)}
            style={{ minHeight: minTouchTarget, justifyContent: "center" }}
          >
            <Badge
              label={`Guided practice: ${guided ? "on" : "off"}`}
              tone={guided ? "teal" : "neutral"}
            />
          </Pressable>
        )}
      </View>
      {guided && signal && !clientLeft && (
        <Text style={[t.small, { paddingHorizontal: spacing.md }]} accessibilityLiveRegion="polite">
          {session.client.name} seems: {signal.words} (guided practice aid)
        </Text>
      )}
      {session.interactionMode === "VOICE" && <VoiceNotice sessionId={id} />}
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: spacing.md, gap: spacing.md }}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={
          <Text style={[t.small, { textAlign: "center", padding: spacing.xl }]}>
            {session.client.name} has just sat down. Open the conversation however feels natural.
          </Text>
        }
        ListFooterComponent={
          clientLeft ? (
            <Card style={{ gap: spacing.md }}>
              <Text style={t.h2} accessibilityLiveRegion="polite">
                {session.client.name} has ended the session
              </Text>
              <Text style={t.body}>
                Ruptures like this happen in real practice too. Your feedback looks at what led here
                and what might have helped repair it.
              </Text>
              <Button title="See your feedback" onPress={() => router.replace(`/report/${id}`)} />
              <Button
                title="Try this scenario again"
                variant="secondary"
                onPress={() => router.replace(`/scenario/${session.scenario.slug}`)}
              />
            </Card>
          ) : waiting ? (
            <Text style={t.small} accessibilityLiveRegion="polite">
              {session.client.name} is responding…
            </Text>
          ) : undefined
        }
        renderItem={({ item: m }) =>
          m.speaker === "CLIENT" ? (
            <View
              style={{ flexDirection: "row", gap: 8, maxWidth: "88%" }}
              accessible
              accessibilityLabel={`${session.client.name} said: ${m.content}`}
            >
              <Avatar
                initials={session.client.avatar.initials}
                hue={session.client.avatar.hue}
                size={32}
              />
              <View
                style={{
                  backgroundColor: colors.white,
                  borderRadius: radii.lg,
                  padding: spacing.md,
                  flexShrink: 1,
                  gap: 4,
                }}
              >
                <ClientReply text={m.content} />
              </View>
            </View>
          ) : (
            <View
              style={{ alignSelf: "flex-end", maxWidth: "88%", alignItems: "flex-end", gap: 4 }}
              accessible
              accessibilityLabel={`You said: ${m.content}${m.failed ? ". Not sent." : ""}`}
            >
              <Text
                style={{
                  backgroundColor: m.failed ? colors.rose100 : colors.navy900,
                  color: m.failed ? colors.ink900 : colors.white,
                  borderRadius: radii.lg,
                  padding: spacing.md,
                  fontSize: fontSizes.md,
                  opacity: m.pending ? 0.6 : 1,
                }}
              >
                {m.content}
              </Text>
              {m.pending && <Text style={t.small}>Sending…</Text>}
              {m.failed && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setMessages((p) =>
                      p.map((x) =>
                        x.clientMessageId === m.clientMessageId
                          ? { ...x, failed: undefined, pending: true }
                          : x,
                      ),
                    );
                    void deliver(m.content, m.clientMessageId!);
                  }}
                  style={{ minHeight: minTouchTarget, justifyContent: "center" }}
                >
                  <Text style={{ color: colors.rose600, fontWeight: "600" }}>
                    Not sent — tap to retry
                  </Text>
                </Pressable>
              )}
            </View>
          )
        }
      />
      <View
        style={{
          flexDirection: "row",
          gap: 8,
          padding: spacing.md,
          backgroundColor: colors.white,
          borderTopWidth: 1,
          borderColor: colors.sand200,
        }}
      >
        <TextInput
          accessibilityLabel={`Your response to ${session.client.name}`}
          value={draft}
          onChangeText={(v) => setDraft(v.slice(0, MAX_MESSAGE_LENGTH))}
          editable={!atLimit && !ending}
          multiline
          placeholder={
            clientLeft
              ? `${session.client.name} has left the session`
              : atLimit
                ? "Message limit reached — end the session"
                : `Respond to ${session.client.name}…`
          }
          placeholderTextColor={colors.slate400}
          style={{
            flex: 1,
            minHeight: minTouchTarget,
            maxHeight: 140,
            borderWidth: 1,
            borderColor: colors.sand200,
            borderRadius: radii.md,
            paddingHorizontal: spacing.md,
            paddingVertical: 10,
            fontSize: fontSizes.md,
            color: colors.ink900,
          }}
        />
        <Button
          title="Send"
          onPress={send}
          disabled={!draft.trim() || waiting || atLimit}
          style={{ minWidth: 72 }}
        />
      </View>
    </KeyboardAvoidingView>
  );
}
