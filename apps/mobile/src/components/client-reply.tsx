import { Text } from "react-native";
import { splitReply } from "@psycoach/shared";
import { colors, fontSizes } from "@psycoach/ui";

/** A fictional client's reply, with [non-verbal cues] shown as distinct italic lines. */
export function ClientReply({ text }: { text: string }) {
  return (
    <>
      {splitReply(text).map((seg, i) =>
        seg.kind === "cue" ? (
          <Text
            key={i}
            accessibilityLabel={`Non-verbal: ${seg.text}`}
            style={{ fontStyle: "italic", color: colors.ink500, fontSize: fontSizes.sm }}
          >
            {seg.text}
          </Text>
        ) : (
          <Text key={i} style={{ fontSize: fontSizes.md, color: colors.ink900 }}>
            {seg.text}
          </Text>
        ),
      )}
    </>
  );
}
