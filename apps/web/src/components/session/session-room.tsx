"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { AlertCircle, ChevronDown, Info, RotateCcw, Send, Square, WifiOff } from "lucide-react";
import {
  MAX_MESSAGE_LENGTH,
  NO_REAL_CLIENT_DATA_NOTICE,
  type MessageDTO,
  type SendMessageResponse,
  type SessionDetailDTO,
} from "@psycoach/shared";
import { api, ApiClientError, newClientMessageId } from "@/lib/api-client";
import { Badge, Button, ClientAvatar, Notice } from "../ui";
import { VoicePanel } from "./voice-panel";
import { ClientReply } from "./client-reply";
import Link from "next/link";

type LocalMessage = MessageDTO & { pending?: boolean; failed?: string; clientMessageId?: string };

function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);
  const mins = Math.max(0, Math.floor((now - new Date(since).getTime()) / 60_000));
  return <span>{mins} min</span>;
}

export function SessionRoom({
  initial,
  scenario,
}: {
  initial: SessionDetailDTO;
  scenario: { briefing: string; objectives: { id: string; label: string }[] };
}) {
  const router = useRouter();
  const online = useOnline();
  const [messages, setMessages] = useState<LocalMessage[]>(initial.messages);
  const [draft, setDraft] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [limits, setLimits] = useState(initial.limits);
  const [error, setError] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [clientLeft, setClientLeft] = useState(false);
  const [signal, setSignal] = useState(initial.clientSignal);
  const [guided, setGuided] = useState(false);
  useEffect(() => {
    try {
      setGuided(initial.guidedAvailable && localStorage.getItem("psychcoach.guided") === "1");
    } catch {
      /* storage unavailable: guided mode simply stays off */
    }
  }, [initial.guidedAvailable]);
  const toggleGuided = (on: boolean) => {
    setGuided(on);
    try {
      localStorage.setItem("psychcoach.guided", on ? "1" : "0");
    } catch {
      /* ignore */
    }
  };
  const [showBrief, setShowBrief] = useState(initial.messages.length === 0);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const wasOffline = useRef(false);

  const scrollToEnd = useCallback(() => {
    requestAnimationFrame(() =>
      listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" }),
    );
  }, []);
  useEffect(scrollToEnd, [messages.length, waiting, clientLeft, scrollToEnd]);

  /** Recover server state (e.g. after reconnecting): authoritative messages plus any unsent local ones. */
  const resync = useCallback(async () => {
    try {
      const { session } = await api<{ session: SessionDetailDTO }>(`/api/sessions/${initial.id}`);
      if (session.status !== "ACTIVE") {
        router.replace(`/sessions/${initial.id}`);
        return;
      }
      setMessages((prev) => [...session.messages, ...prev.filter((m) => m.failed)]);
      setLimits(session.limits);
    } catch {
      /* stay with local state; banner shows offline */
    }
  }, [initial.id, router]);

  useEffect(() => {
    if (!online) wasOffline.current = true;
    else if (wasOffline.current) {
      wasOffline.current = false;
      void resync();
    }
  }, [online, resync]);

  async function deliver(content: string, clientMessageId: string) {
    setWaiting(true);
    setError(null);
    try {
      const res = await api<SendMessageResponse>(`/api/sessions/${initial.id}/messages`, {
        method: "POST",
        json: { content, clientMessageId },
      });
      setMessages((prev) => [
        ...prev.filter((m) => m.clientMessageId !== clientMessageId),
        res.studentMessage,
        res.clientMessage,
      ]);
      setLimits(res.limits);
      if (res.clientSignal) setSignal(res.clientSignal);
      if (res.sessionEnded) setClientLeft(true);
    } catch (e) {
      const err = e as ApiClientError;
      if (err.code === "session_not_active") {
        router.replace(`/sessions/${initial.id}`);
        return;
      }
      setMessages((prev) =>
        prev.map((m) =>
          m.clientMessageId === clientMessageId ? { ...m, pending: false, failed: err.message } : m,
        ),
      );
      if (err.status === 429 || err.code === "message_limit") setError(err.message);
    } finally {
      setWaiting(false);
      inputRef.current?.focus();
    }
  }

  function send() {
    const content = draft.trim();
    if (!content || waiting) return;
    const clientMessageId = newClientMessageId();
    const nextSeq = (messages.at(-1)?.sequenceNumber ?? 0) + 1;
    setMessages((prev) => [
      ...prev,
      {
        id: `local-${clientMessageId}`,
        clientMessageId,
        speaker: "STUDENT",
        content,
        sequenceNumber: nextSeq,
        createdAt: new Date().toISOString(),
        pending: true,
      },
    ]);
    setDraft("");
    setShowBrief(false);
    void deliver(content, clientMessageId);
  }

  function retry(m: LocalMessage) {
    if (!m.clientMessageId) return;
    setMessages((prev) =>
      prev.map((x) =>
        x.clientMessageId === m.clientMessageId ? { ...x, pending: true, failed: undefined } : x,
      ),
    );
    void deliver(m.content, m.clientMessageId);
  }

  async function endSession() {
    setEnding(true);
    try {
      await api(`/api/sessions/${initial.id}/complete`, { method: "POST" });
      router.push(`/sessions/${initial.id}`);
    } catch (e) {
      setError((e as ApiClientError).message);
      setEnding(false);
      setConfirmEnd(false);
    }
  }

  const atLimit = limits.studentMessagesUsed >= limits.maxStudentMessages || clientLeft;
  const studentCount = messages.filter((m) => m.speaker === "STUDENT").length;

  return (
    <div className="flex h-[calc(100dvh-7.75rem)] flex-col lg:h-[calc(100dvh-3rem)]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-sand-200 pb-4">
        <div className="flex items-center gap-3">
          <ClientAvatar
            initials={initial.client.avatar.initials}
            hue={initial.client.avatar.hue}
            label={`Abstract avatar for fictional client ${initial.client.name}`}
          />
          <div>
            <h1 className="font-serif text-xl font-semibold leading-tight">
              {initial.client.name}, {initial.client.age}
            </h1>
            <p className="text-xs text-ink-500">
              {initial.scenario.title} · fictional client · <Elapsed since={initial.startedAt} />
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            tone={initial.simulator.mock ? "lavender" : "teal"}
            title={initial.simulator.label}
          >
            {initial.simulator.mock ? "Demo simulator" : "AI simulator"}
          </Badge>
          <Badge tone="neutral">
            {studentCount}/{limits.maxStudentMessages} messages
          </Badge>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setConfirmEnd(true)}
            disabled={ending || clientLeft}
          >
            <Square aria-hidden className="size-3.5" /> End session
          </Button>
        </div>
      </header>

      {!online && (
        <div
          role="status"
          className="mt-3 flex items-center gap-2 rounded-xl bg-amber-100 px-4 py-2 text-sm text-amber-700"
        >
          <WifiOff aria-hidden className="size-4" /> You&apos;re offline. Messages will need to be
          resent when your connection returns; your session is saved.
        </div>
      )}
      {initial.simulator.mock && (
        <p className="mt-3 hidden text-xs text-ink-500 sm:block">
          <Info aria-hidden className="mr-1 inline size-3.5" />
          {initial.simulator.label}. Replies come from scripted scenario content, so they are
          simpler than an AI client.
        </p>
      )}

      <div className="mt-3">
        <button
          onClick={() => setShowBrief((v) => !v)}
          aria-expanded={showBrief}
          className="inline-flex min-h-9 items-center gap-1 text-sm font-medium text-lavender-600"
        >
          <ChevronDown
            aria-hidden
            className={clsx("size-4 transition", showBrief && "rotate-180")}
          />{" "}
          Briefing &amp; objectives
        </button>
        {showBrief && (
          <div className="mt-2 rounded-xl border border-sand-200 bg-white p-4 text-sm">
            <p className="text-ink-700">{scenario.briefing}</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {scenario.objectives.map((o) => (
                <li key={o.id}>
                  <Badge tone="lavender">{o.label}</Badge>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-ink-500">{NO_REAL_CLIENT_DATA_NOTICE}</p>
          </div>
        )}
      </div>

      {initial.guidedAvailable && (
        <label className="mt-2 inline-flex min-h-9 items-center gap-2 text-sm text-ink-700">
          <input
            type="checkbox"
            checked={guided}
            onChange={(e) => toggleGuided(e.target.checked)}
            className="size-4 accent-lavender-600"
          />
          Guided practice: show how {initial.client.name} seems after each reply
        </label>
      )}

      {initial.interactionMode === "VOICE" && (
        <VoicePanel
          sessionId={initial.id}
          onTranscript={(created) =>
            setMessages((prev) => [
              ...prev,
              ...created.filter((c) => !prev.some((p) => p.id === c.id)),
            ])
          }
        />
      )}

      <div
        ref={listRef}
        className="mt-4 flex-1 space-y-4 overflow-y-auto rounded-2xl bg-sand-100/50 p-4 sm:p-6"
        aria-label="Conversation"
        role="log"
        aria-live="polite"
        aria-relevant="additions"
      >
        {messages.length === 0 && (
          <div className="mx-auto max-w-md py-10 text-center text-sm text-ink-500">
            <p className="font-medium text-ink-700">{initial.client.name} has just sat down.</p>
            <p className="mt-1">
              Open the conversation however feels natural — for example, introduce yourself and how
              the session works.
            </p>
          </div>
        )}
        {messages.map((m) =>
          m.speaker === "CLIENT" ? (
            <div key={m.id} className="flex max-w-[88%] gap-3 sm:max-w-[75%]">
              <ClientAvatar
                initials={initial.client.avatar.initials}
                hue={initial.client.avatar.hue}
                size="sm"
                label={`${initial.client.name} (fictional client)`}
              />
              <div>
                <p className="sr-only">{initial.client.name} said:</p>
                <div className="space-y-1 rounded-2xl rounded-tl-sm bg-white px-4 py-3 text-[15px] leading-relaxed shadow-soft">
                  <ClientReply text={m.content} />
                </div>
              </div>
            </div>
          ) : m.speaker === "STUDENT" ? (
            <div key={m.id} className="ml-auto flex max-w-[88%] flex-col items-end sm:max-w-[75%]">
              <p className="sr-only">You said:</p>
              <p
                className={clsx(
                  "whitespace-pre-wrap rounded-2xl rounded-tr-sm px-4 py-3 text-[15px] leading-relaxed",
                  m.failed
                    ? "border border-rose-700/40 bg-rose-100 text-ink-900"
                    : "bg-navy-900 text-white",
                  m.pending && "opacity-70",
                )}
              >
                {m.content}
              </p>
              {m.pending && <span className="mt-1 text-xs text-ink-500">Sending…</span>}
              {m.failed && (
                <span className="mt-1 flex items-center gap-2 text-xs text-rose-700">
                  <AlertCircle aria-hidden className="size-3.5" /> Not sent. {m.failed}
                  <button
                    onClick={() => retry(m)}
                    className="inline-flex min-h-9 items-center gap-1 font-medium underline"
                  >
                    <RotateCcw aria-hidden className="size-3" /> Retry
                  </button>
                </span>
              )}
            </div>
          ) : (
            <p key={m.id} className="text-center text-xs text-ink-500">
              {m.content}
            </p>
          ),
        )}
        {waiting && (
          <div
            className="flex items-center gap-3"
            role="status"
            aria-label={`${initial.client.name} is responding`}
          >
            <ClientAvatar
              initials={initial.client.avatar.initials}
              hue={initial.client.avatar.hue}
              size="sm"
            />
            <span
              className="pc-typing inline-flex gap-1 rounded-2xl bg-white px-4 py-3 shadow-soft"
              aria-hidden
            >
              <span className="size-2 rounded-full bg-ink-500" />
              <span className="size-2 rounded-full bg-ink-500" />
              <span className="size-2 rounded-full bg-ink-500" />
            </span>
          </div>
        )}
        {clientLeft && (
          <div
            role="status"
            className="mx-auto mt-2 max-w-md rounded-2xl border border-sand-300 bg-white p-5 text-center shadow-soft"
          >
            <p className="font-serif text-lg font-semibold">
              {initial.client.name} has ended the session
            </p>
            <p className="mt-1 text-sm text-ink-500">
              Ruptures like this happen in real practice too, and they&apos;re one of the most
              useful things to reflect on. Your feedback looks at what led here and what might have
              helped repair it.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Link
                href={`/sessions/${initial.id}`}
                className="inline-flex min-h-11 items-center rounded-xl bg-navy-900 px-4 text-sm font-medium text-white hover:bg-navy-700"
              >
                See your feedback
              </Link>
              <Link
                href={`/scenarios/${initial.scenario.slug}`}
                className="inline-flex min-h-11 items-center rounded-xl border border-sand-300 bg-white px-4 text-sm font-medium hover:bg-sand-100"
              >
                Try this scenario again
              </Link>
            </div>
          </div>
        )}
      </div>

      {guided && signal && !clientLeft && (
        <p className="mt-2 text-sm text-ink-700" aria-live="polite">
          <span className="font-medium">{initial.client.name} seems:</span> {signal.words}
          <span className="ml-2 text-xs text-ink-500">(guided practice aid)</span>
        </p>
      )}

      {error && (
        <Notice tone="warning" className="mt-3">
          {error}
        </Notice>
      )}

      <form
        className="mt-3 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <label htmlFor="composer" className="sr-only">
          Your response to {initial.client.name}
        </label>
        <div className="flex-1">
          <textarea
            id="composer"
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, MAX_MESSAGE_LENGTH))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            rows={2}
            disabled={atLimit || ending}
            placeholder={
              clientLeft
                ? `${initial.client.name} has left the session.`
                : atLimit
                  ? "Message limit reached — end the session to see feedback."
                  : `Respond to ${initial.client.name}…`
            }
            className="block max-h-40 min-h-14 w-full resize-y rounded-2xl border border-sand-300 bg-white px-4 py-3 text-base focus:border-lavender-500 focus:outline-none focus:ring-2 focus:ring-lavender-100"
            aria-describedby="composer-count"
          />
          <p id="composer-count" className="mt-1 flex justify-between text-xs text-ink-500">
            <span className="hidden sm:inline">Enter to send · Shift+Enter for a new line</span>
            <span className="ml-auto">
              {draft.length}/{MAX_MESSAGE_LENGTH}
            </span>
          </p>
        </div>
        <Button
          type="submit"
          size="lg"
          className="mb-5 size-14 shrink-0 rounded-2xl p-0"
          disabled={!draft.trim() || waiting || atLimit}
          aria-label="Send message"
        >
          <Send aria-hidden className="size-5" />
        </Button>
      </form>

      {confirmEnd && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-navy-950/50 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="end-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 id="end-title" className="font-serif text-xl font-semibold">
              End this session?
            </h2>
            <p className="mt-2 text-sm text-ink-700">
              You won&apos;t be able to send more messages. PsychCoach will prepare reflective
              feedback from your transcript.
              {studentCount < 3 &&
                " With fewer than three messages there may not be enough evidence for much feedback."}
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirmEnd(false)} autoFocus>
                Keep talking
              </Button>
              <Button onClick={endSession} loading={ending}>
                End and get feedback
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
