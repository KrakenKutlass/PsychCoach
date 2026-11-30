import { useEffect, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type RefreshControlProps,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import NetInfo from "@react-native-community/netinfo";
import {
  avatarColors,
  colors,
  fontSizes,
  minTouchTarget,
  radii,
  semantic,
  spacing,
} from "@psycoach/ui";

export const t = StyleSheet.create({
  h1: { fontSize: fontSizes.xxl, fontWeight: "700", color: semantic.text },
  h2: { fontSize: fontSizes.lg, fontWeight: "700", color: semantic.text },
  body: { fontSize: fontSizes.md, color: colors.ink700, lineHeight: 22 },
  small: { fontSize: fontSizes.sm, color: semantic.textMuted, lineHeight: 20 },
  label: { fontSize: fontSizes.sm, fontWeight: "600", color: semantic.text },
});

export function OfflineBanner() {
  const [offline, setOffline] = useState(false);
  useEffect(() => NetInfo.addEventListener((s) => setOffline(s.isConnected === false)), []);
  if (!offline) return null;
  return (
    <View accessibilityRole="alert" style={styles.offline}>
      <Text style={{ color: colors.amber600, fontWeight: "600" }}>
        You&apos;re offline. Changes will be retried when you reconnect.
      </Text>
    </View>
  );
}

export function Screen({
  children,
  scroll = true,
  refreshControl,
  style,
}: {
  children: ReactNode;
  scroll?: boolean;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <SafeAreaView
      edges={["left", "right"]}
      style={{ flex: 1, backgroundColor: semantic.background }}
    >
      <OfflineBanner />
      {scroll ? (
        <ScrollView
          contentContainerStyle={[
            { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxxl },
            style,
          ]}
          refreshControl={refreshControl}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, style]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

type Variant = "primary" | "secondary" | "accent" | "danger" | "ghost";
export function Button({
  title,
  onPress,
  variant = "primary",
  loading,
  disabled,
  accessibilityHint,
  style,
}: { title: string; variant?: Variant; loading?: boolean; style?: StyleProp<ViewStyle> } & Pick<
  PressableProps,
  "onPress" | "disabled" | "accessibilityHint"
>) {
  const bg = {
    primary: colors.navy900,
    accent: colors.lavender500,
    secondary: colors.white,
    danger: colors.rose600,
    ghost: "transparent",
  }[variant];
  const fg = variant === "secondary" || variant === "ghost" ? semantic.text : colors.white;
  const isDisabled = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          opacity: isDisabled ? 0.55 : pressed ? 0.85 : 1,
          borderWidth: variant === "secondary" ? 1 : 0,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text style={{ color: fg, fontSize: fontSizes.md, fontWeight: "600" }}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

const badgeTones = {
  neutral: { bg: colors.sand100, fg: colors.ink700 },
  lavender: { bg: colors.lavender100, fg: "#5a4ea8" },
  teal: { bg: colors.teal100, fg: colors.teal600 },
  blue: { bg: colors.blue100, fg: "#3d5f9f" },
  amber: { bg: colors.amber100, fg: colors.amber600 },
};
export function Badge({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: keyof typeof badgeTones;
}) {
  const c = badgeTones[tone];
  return (
    <View
      style={{
        backgroundColor: c.bg,
        borderRadius: radii.pill,
        paddingHorizontal: 10,
        paddingVertical: 3,
        alignSelf: "flex-start",
      }}
    >
      <Text style={{ color: c.fg, fontSize: fontSizes.xs, fontWeight: "600" }}>{label}</Text>
    </View>
  );
}

export function Notice({
  title,
  children,
  tone = "info",
}: {
  title?: string;
  children: ReactNode;
  tone?: "info" | "warning" | "demo";
}) {
  const bg = { info: colors.blue100, warning: colors.amber100, demo: colors.lavender100 }[tone];
  return (
    <View
      accessibilityRole={tone === "warning" ? "alert" : "summary"}
      style={{ backgroundColor: bg, borderRadius: radii.md, padding: spacing.md, gap: 4 }}
    >
      {title && <Text style={t.label}>{title}</Text>}
      {typeof children === "string" ? <Text style={t.small}>{children}</Text> : children}
    </View>
  );
}

export function Avatar({
  initials,
  hue,
  size = 48,
  label,
}: {
  initials: string;
  hue: number;
  size?: number;
  label?: string;
}) {
  const c = avatarColors(hue);
  return (
    <View
      accessible
      accessibilityLabel={label ?? `Abstract avatar for fictional client ${initials}`}
      style={{
        width: size,
        height: size,
        borderRadius: size / 3,
        backgroundColor: c.bg,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ color: c.fg, fontSize: size / 2.4, fontWeight: "700" }}>{initials}</Text>
    </View>
  );
}

export function Field({
  label,
  error,
  ...props
}: TextInputProps & { label: string; error?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={t.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.slate400}
        style={[styles.input, error ? { borderColor: colors.rose600 } : null]}
        {...props}
      />
      {error && <Text style={{ color: colors.rose600, fontSize: fontSizes.xs }}>{error}</Text>}
    </View>
  );
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={{ padding: spacing.xxl, alignItems: "center" }}
    >
      <ActivityIndicator color={colors.lavender500} />
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card style={{ gap: spacing.md }}>
      <Text style={t.h2}>Couldn&apos;t load this</Text>
      <Text style={t.body}>{message}</Text>
      {onRetry && <Button title="Try again" variant="secondary" onPress={onRetry} />}
    </Card>
  );
}

export function Empty({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <View
      style={{
        borderWidth: 1,
        borderStyle: "dashed",
        borderColor: colors.sand200,
        borderRadius: radii.lg,
        padding: spacing.xl,
        alignItems: "center",
        gap: spacing.sm,
      }}
    >
      <Text style={t.h2}>{title}</Text>
      {body && <Text style={[t.small, { textAlign: "center" }]}>{body}</Text>}
      {action}
    </View>
  );
}

export function Checkbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      style={{
        flexDirection: "row",
        gap: spacing.md,
        alignItems: "flex-start",
        minHeight: minTouchTarget,
        paddingVertical: 6,
      }}
    >
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 6,
          borderWidth: 2,
          borderColor: colors.lavender500,
          backgroundColor: checked ? colors.lavender500 : colors.white,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {checked && <Text style={{ color: colors.white, fontWeight: "800" }}>✓</Text>}
      </View>
      <Text style={[t.body, { flex: 1 }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: minTouchTarget,
    borderRadius: radii.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    borderColor: colors.sand200,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.sand200,
    gap: spacing.sm,
  },
  input: {
    minHeight: minTouchTarget,
    borderWidth: 1,
    borderColor: colors.sand200,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    fontSize: fontSizes.md,
    backgroundColor: colors.white,
    color: semantic.text,
  },
  offline: {
    backgroundColor: colors.amber100,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
});
