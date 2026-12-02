import { splitReply } from "@psycoach/shared";

/** Renders a fictional client's reply, showing [non-verbal cues] as distinct italic lines. */
export function ClientReply({ text }: { text: string }) {
  const segments = splitReply(text);
  return (
    <>
      {segments.map((seg, i) =>
        seg.kind === "cue" ? (
          <span key={i} className="block text-sm italic text-ink-500">
            <span className="sr-only">Non-verbal: </span>
            {seg.text}
          </span>
        ) : (
          <span key={i} className="block whitespace-pre-wrap">
            {seg.text}
          </span>
        ),
      )}
    </>
  );
}
