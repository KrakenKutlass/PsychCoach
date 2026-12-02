"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, ShieldAlert } from "lucide-react";
import type { MessageDTO, VoiceSessionResponse } from "@psycoach/shared";
import { api, newClientMessageId } from "@/lib/api-client";
import { Button, Notice } from "../ui";

type VoiceState =
  | { kind: "idle" }
  | { kind: "explain" }
  | { kind: "requesting" }
  | { kind: "unavailable"; message: string }
  | { kind: "denied" }
  | { kind: "connecting" }
  | { kind: "connected"; muted: boolean }
  | { kind: "error"; message: string };

/**
 * Live voice via the provider's realtime WebRTC API, using a short-lived credential issued by our
 * backend. Raw audio flows browser <-> provider only; PsychCoach stores text transcripts, never audio.
 */
export function VoicePanel({
  sessionId,
  onTranscript,
}: {
  sessionId: string;
  onTranscript: (m: MessageDTO[]) => void;
}) {
  const [state, setState] = useState<VoiceState>({ kind: "idle" });
  const [disclosure, setDisclosure] = useState<string | null>(null);
  const pc = useRef<RTCPeerConnection | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const audioEl = useRef<HTMLAudioElement | null>(null);
  const startedAt = useRef<number | null>(null);

  useEffect(() => () => void stop(), []); // eslint-disable-line react-hooks/exhaustive-deps

  async function persist(speaker: "STUDENT" | "CLIENT", content: string) {
    if (!content.trim()) return;
    try {
      const res = await api<{ messages: MessageDTO[] }>(`/api/sessions/${sessionId}/transcript`, {
        method: "POST",
        json: {
          entries: [{ speaker, content: content.trim(), clientMessageId: newClientMessageId() }],
        },
      });
      onTranscript(res.messages);
    } catch {
      /* transcript gaps are tolerated; the conversation continues */
    }
  }

  async function start() {
    setState({ kind: "requesting" });
    let cred: VoiceSessionResponse;
    try {
      cred = await api<VoiceSessionResponse>("/api/voice/session", {
        method: "POST",
        json: { sessionId },
      });
    } catch (e) {
      setState({ kind: "error", message: (e as Error).message });
      return;
    }
    if (!cred.available) {
      setState({ kind: "unavailable", message: cred.message });
      return;
    }
    setDisclosure(cred.disclosure);
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setState({ kind: "denied" });
      return;
    }
    setState({ kind: "connecting" });
    try {
      const peer = new RTCPeerConnection();
      pc.current = peer;
      audioEl.current = audioEl.current ?? new Audio();
      audioEl.current.autoplay = true;
      peer.ontrack = (e) => {
        if (audioEl.current) audioEl.current.srcObject = e.streams[0] ?? null;
      };
      stream.current.getTracks().forEach((t) => peer.addTrack(t, stream.current!));
      const channel = peer.createDataChannel("oai-events");
      channel.onmessage = (ev) => {
        try {
          const event = JSON.parse(ev.data as string) as { type: string; transcript?: string };
          if (event.type === "conversation.item.input_audio_transcription.completed")
            void persist("STUDENT", event.transcript ?? "");
          if (event.type === "response.output_audio_transcript.done")
            void persist("CLIENT", event.transcript ?? "");
        } catch {
          /* ignore malformed events */
        }
      };
      peer.onconnectionstatechange = () => {
        if (peer.connectionState === "failed" || peer.connectionState === "disconnected") {
          setState({
            kind: "error",
            message: "The voice connection was lost. You can reconnect or continue by text.",
          });
          void stop(false);
        }
      };
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      const res = await fetch(`${cred.connectUrl}?model=${encodeURIComponent(cred.model)}`, {
        method: "POST",
        body: offer.sdp,
        headers: {
          Authorization: `Bearer ${cred.clientSecret}`,
          "Content-Type": "application/sdp",
        },
      });
      if (!res.ok) throw new Error(`Provider rejected the connection (${res.status})`);
      await peer.setRemoteDescription({ type: "answer", sdp: await res.text() });
      startedAt.current = Date.now();
      setState({ kind: "connected", muted: false });
    } catch (e) {
      await stop(false);
      setState({
        kind: "error",
        message: `Couldn't connect to the voice provider. ${(e as Error).message}. Text mode still works.`,
      });
    }
  }

  async function stop(resetState = true) {
    pc.current?.close();
    pc.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (startedAt.current) {
      const seconds = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
      startedAt.current = null;
      await api("/api/voice/usage", { method: "POST", json: { sessionId, seconds } }).catch(
        () => undefined,
      );
    }
    if (resetState) setState({ kind: "idle" });
  }

  function toggleMute() {
    if (state.kind !== "connected") return;
    stream.current?.getAudioTracks().forEach((t) => (t.enabled = state.muted));
    setState({ kind: "connected", muted: !state.muted });
  }

  return (
    <section
      aria-label="Voice practice"
      className="mt-3 rounded-2xl border border-sand-200 bg-white p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-medium" role="status">
          <span
            className={`inline-block size-2.5 rounded-full ${state.kind === "connected" ? "bg-teal-500" : state.kind === "connecting" || state.kind === "requesting" ? "bg-amber-700" : "bg-sand-300"}`}
            aria-hidden
          />
          Voice:{" "}
          {
            {
              idle: "not connected",
              explain: "not connected",
              requesting: "checking availability…",
              unavailable: "unavailable",
              denied: "microphone blocked",
              connecting: "connecting…",
              connected:
                state.kind === "connected" && state.muted
                  ? "connected (muted)"
                  : "connected — listening",
              error: "disconnected",
            }[state.kind]
          }
        </p>
        <div className="flex gap-2">
          {state.kind === "connected" ? (
            <>
              <Button variant="secondary" size="sm" onClick={toggleMute} aria-pressed={state.muted}>
                {state.muted ? (
                  <MicOff aria-hidden className="size-4" />
                ) : (
                  <Mic aria-hidden className="size-4" />
                )}{" "}
                {state.muted ? "Unmute" : "Mute"}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => void stop()}>
                <PhoneOff aria-hidden className="size-4" /> Stop voice
              </Button>
            </>
          ) : (
            state.kind !== "connecting" &&
            state.kind !== "requesting" && (
              <Button size="sm" onClick={() => setState({ kind: "explain" })}>
                <Mic aria-hidden className="size-4" />{" "}
                {state.kind === "error" ? "Reconnect voice" : "Start voice"}
              </Button>
            )
          )}
        </div>
      </div>
      {state.kind === "explain" && (
        <div className="mt-3 space-y-3 text-sm">
          <Notice title="Microphone permission">
            PsychCoach will ask your browser for microphone access so you can speak with the
            fictional client. Audio is streamed to a third-party AI voice provider for real-time
            processing and is not recorded by PsychCoach; only the text transcript is saved. You can
            stop at any time and continue by text.
          </Notice>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => void start()}>
              Allow microphone and connect
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setState({ kind: "idle" })}>
              Not now
            </Button>
          </div>
        </div>
      )}
      {state.kind === "unavailable" && (
        <Notice className="mt-3" title="Voice unavailable">
          {state.message}
        </Notice>
      )}
      {state.kind === "denied" && (
        <Notice tone="warning" className="mt-3" title="Microphone access was blocked">
          <ShieldAlert aria-hidden className="mr-1 inline size-4" /> Allow microphone access in your
          browser&apos;s site settings, then try again. Text mode remains available below.
        </Notice>
      )}
      {state.kind === "error" && (
        <Notice tone="warning" className="mt-3">
          {state.message}
        </Notice>
      )}
      {state.kind === "connected" && disclosure && (
        <p className="mt-2 text-xs text-ink-500">{disclosure}</p>
      )}
    </section>
  );
}
