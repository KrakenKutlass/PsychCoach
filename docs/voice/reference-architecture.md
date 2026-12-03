# Voice reference architecture

Design document for Phase 1. The interfaces below are a specification written in TypeScript
notation for readability; they are not application code and nothing in the repository imports
them yet. If the voice service is written in Python (recommended), the same contracts become
`typing.Protocol` classes with identical names, fields and semantics.

See [`../voice-chat-options.md`](../voice-chat-options.md) for the options appraisal.

## 1. Principles

1. **Two paths, one session contract.** A session is either a *pipeline* session
   (`STTProvider` then `LLMProvider` then `TTSProvider`) or a *speech-to-speech* session
   (`SpeechToSpeechProvider`). Both emit the same `VoiceEvent` stream, so the browser, captions,
   transcript storage and latency logging do not care which path is running.
2. **The simulation engine owns the reply.** In pipeline mode the "LLM" stage is PsychCoach's
   simulation turn (`sessions/service.ts`), which wraps an `LLMProvider`. In speech-to-speech mode
   the engine updates provider instructions between turns and receives transcripts afterwards.
3. **Config selects providers.** Provider names, models, voices, timeouts and retry policies come
   from environment variables and the persona YAML. No provider is chosen in code.
4. **Every external call has a timeout, a retry policy and a cancellation signal.** Barge-in
   cancels in-flight LLM and TTS work through the same signal.
5. **Logs carry ids, counts and timings only.** Never audio, transcript text or keys.

## 2. Components

```mermaid
flowchart TB
  subgraph Browser
    UI[Voice panel: push-to-talk, hands-free, text fallback, captions]
    RTC[WebRTC peer]
  end
  subgraph Web[PsychCoach web, Next.js]
    TOK[POST /api/sessions/:id/voice-token]
    TURN[Internal turn API: simulation engine]
    STORE[(Postgres: messages, voice metrics)]
  end
  subgraph Voice[Voice service, Pipecat]
    SIG[Signalling + token check]
    VAD[VAD + turn detector]
    REG[Provider registry from config]
    PIPE[Pipeline runner]
    S2S[Speech-to-speech runner]
    LAT[Latency recorder]
  end
  UI --> TOK --> UI
  UI --> RTC <--> SIG
  SIG --> VAD --> PIPE
  REG --> PIPE
  REG --> S2S
  PIPE <--> TURN --> STORE
  S2S --> TURN
  PIPE --> LAT --> STORE
  S2S --> LAT
```

## 3. Shared types

```ts
/** Audio exchanged between stages. PCM16 little-endian mono unless stated. */
interface AudioFormat {
  encoding: 'pcm16' | 'opus' | 'mp3' | 'mulaw';
  sampleRateHz: 8000 | 16000 | 24000 | 44100 | 48000;
  channels: 1;
}

interface AudioChunk {
  format: AudioFormat;
  data: Uint8Array;
  /** Milliseconds since the start of the session, monotonic. */
  timestampMs: number;
}

/** Passed to every call. Aborting it is how barge-in and session end cancel work. */
interface CallContext {
  sessionId: string;      // PsychCoach session id, never a user id in logs
  turnId: string;         // unique per student turn, used for idempotency
  signal: AbortSignal;
  deadlineMs: number;     // absolute deadline; adapters derive their own timeouts from it
}

interface RetryPolicy {
  maxAttempts: number;        // including the first attempt
  initialDelayMs: number;
  maxDelayMs: number;
  multiplier: number;         // exponential backoff factor
  jitter: 'full' | 'none';
  /** Only retry before the first byte of a stream; never replay a stream mid-way. */
  retryOn: ReadonlyArray<ProviderErrorCode>;
}

type ProviderErrorCode =
  | 'timeout'
  | 'rate_limited'
  | 'unavailable'
  | 'auth'
  | 'bad_request'
  | 'content_filtered'
  | 'cancelled'
  | 'unknown';

/** All adapters throw this and nothing else. */
interface ProviderError {
  name: 'ProviderError';
  provider: string;           // e.g. 'deepgram', 'kokoro-fastapi'
  stage: 'stt' | 'llm' | 'tts' | 's2s';
  code: ProviderErrorCode;
  retryable: boolean;
  httpStatus?: number;
  message: string;            // safe to log: no content, no keys
}

interface ProviderHealth {
  provider: string;
  configured: boolean;
  /** Human-readable reason shown in the UI when not configured, per the honesty rule. */
  issue?: string;
}
```

## 4. Provider interfaces

### 4.1 STTProvider

```ts
interface TranscriptEvent {
  type:
    | 'partial'          // interim text, may change
    | 'final'            // stable text for a segment
    | 'speech_started'   // use to trigger barge-in
    | 'end_of_turn'      // provider-detected end of turn (Flux EndOfTurn and similar)
    | 'eager_end_of_turn'
    | 'turn_resumed';
  text: string;          // verbatim, no filler removal
  confidence?: number;
  startMs?: number;
  endMs?: number;
}

interface STTStreamOptions {
  locale: string;                 // e.g. 'en-GB'
  inputFormat: AudioFormat;
  verbatim: true;                 // the type forces it: cleaned transcripts break verifyEvidence
  endOfTurn?: { threshold?: number; eagerThreshold?: number; timeoutMs?: number };
  keywords?: ReadonlyArray<string>; // client names from the scenario, to improve accuracy
}

interface STTStream {
  write(chunk: AudioChunk): void;
  /** Flush and end the current utterance (push-to-talk release). */
  endUtterance(): void;
  events(): AsyncIterable<TranscriptEvent>;
  close(): Promise<void>;
}

interface STTProvider {
  readonly name: string;
  readonly capabilities: {
    streaming: boolean;
    partials: boolean;
    providerEndOfTurn: boolean;   // false means rely on Smart Turn
    locales: ReadonlyArray<string>;
  };
  health(): Promise<ProviderHealth>;
  openStream(ctx: CallContext, options: STTStreamOptions): Promise<STTStream>;
  /** Batch fallback for providers without streaming (OpenAI-compatible transcriptions). */
  transcribe(ctx: CallContext, audio: AudioChunk[], options: STTStreamOptions): Promise<string>;
}
```

### 4.2 LLMProvider

This matches the existing `apps/web/src/server/ai/providers.ts` adapters and adds token streaming.

```ts
interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface LLMRequest {
  model: string;
  messages: ReadonlyArray<ChatMessage>;
  maxTokens: number;
  temperature?: number;
  /** Provider-specific extras, e.g. disabling reasoning on vLLM. From config only. */
  extraBody?: Record<string, unknown>;
}

type LLMStreamEvent =
  | { type: 'token'; text: string }
  | { type: 'done'; finishReason: 'stop' | 'length' | 'cancelled'; outputTokens?: number };

interface LLMProvider {
  readonly name: string;
  health(): Promise<ProviderHealth>;
  complete(ctx: CallContext, req: LLMRequest): Promise<string>;
  /** Must strip <think> blocks before emitting tokens, as the current adapter does. */
  stream(ctx: CallContext, req: LLMRequest): AsyncIterable<LLMStreamEvent>;
}
```

The pipeline does not call `LLMProvider` directly. It calls the simulation turn:

```ts
interface SimulationTurnPort {
  /** Idempotent on turnId (maps to clientMessageId). Streams reply text with stage directions. */
  streamClientReply(ctx: CallContext, studentText: string): AsyncIterable<LLMStreamEvent>;
  /** Final state after the turn: stance, ended, endReason, nonverbal cue. */
  turnOutcome(ctx: CallContext): Promise<{
    stance: 'settled' | 'uneasy' | 'irritated' | 'leaving' | 'left';
    sessionEnded: boolean;
  }>;
}
```

### 4.3 TTSProvider

```ts
interface VoiceSettings {
  voiceId: string;              // provider-specific: 'bf_emma', an ElevenLabs id, 'en-GB-...'
  locale: string;               // 'en-GB'
  speed: number;                // 1.0 = normal; adapters clamp to their range
  style?: string;               // free text, mapped to instructions where supported
  /** Provider-specific knobs from persona YAML, passed through unchanged. */
  providerOptions?: Record<string, unknown>;
}

interface TTSRequest {
  text: string;                 // one sentence or clause; stage directions already removed
  voice: VoiceSettings;
  outputFormat: AudioFormat;
}

interface TTSProvider {
  readonly name: string;
  readonly capabilities: {
    streaming: boolean;
    speedRange: readonly [number, number];
    supportsStyle: boolean;
    outputFormats: ReadonlyArray<AudioFormat>;
  };
  health(): Promise<ProviderHealth>;
  /** Yields audio as soon as the provider produces it. Aborting ctx.signal stops it immediately. */
  synthesise(ctx: CallContext, req: TTSRequest): AsyncIterable<AudioChunk>;
  listVoices?(ctx: CallContext): Promise<ReadonlyArray<{ id: string; label: string; locale: string }>>;
}
```

### 4.4 SpeechToSpeechProvider

```ts
interface S2SSessionConfig {
  model: string;
  instructions: string;         // built by simulation/prompt.ts, never by the browser
  voice: VoiceSettings;
  turnDetection: 'server_vad' | 'semantic' | 'push_to_talk';
  /** Text-only output enables the hybrid: provider listens, our TTSProvider speaks. */
  outputModalities: ReadonlyArray<'audio' | 'text'>;
  inputTranscription: boolean;  // required: transcripts feed state and assessment
  maxDurationMs: number;
}

type S2SEvent =
  | { type: 'student_transcript'; text: string; final: boolean }
  | { type: 'client_transcript'; text: string; final: boolean }
  | { type: 'client_audio'; chunk: AudioChunk }
  | { type: 'speech_started' }
  | { type: 'response_done' }
  | { type: 'error'; error: ProviderError };

/** How the browser reaches the provider. */
type S2SConnection =
  | { kind: 'browser-webrtc'; ephemeralSecret: string; expiresAt: string; sdpUrl: string }
  | { kind: 'server-relay' };   // provider is WebSocket-only; the voice service bridges audio

interface SpeechToSpeechProvider {
  readonly name: string;        // 'openai-realtime', 'openai-gpt-live', 'eleven-realtime', 'gemini-live'
  health(): Promise<ProviderHealth>;
  openSession(ctx: CallContext, config: S2SSessionConfig): Promise<{
    connection: S2SConnection;
    events(): AsyncIterable<S2SEvent>;
    sendAudio(chunk: AudioChunk): void;          // server-relay only
    updateInstructions(instructions: string): Promise<void>; // after each state update
    interrupt(): Promise<void>;
    close(): Promise<void>;
  }>;
}
```

## 5. Pipeline turn sequence

```mermaid
sequenceDiagram
  participant B as Browser
  participant V as Voice service
  participant S as STTProvider
  participant W as Simulation turn (web)
  participant T as TTSProvider
  B->>V: audio frames (WebRTC)
  V->>S: write(chunk)
  S-->>V: partial "I wonder"
  V-->>B: caption (partial)
  S-->>V: end_of_turn "I wonder what brought you here today"
  Note over V: t0 = end of speech
  V->>W: streamClientReply(turnId, text)
  W-->>V: token stream (t1 = first token)
  V->>V: split sentences, strip [stage directions]
  V->>T: synthesise(first sentence)
  T-->>V: audio (t2 = first audio)
  V-->>B: audio + client caption + stage direction caption
  B->>V: speech_started (student talks over client)
  V->>V: abort turn signal: cancel LLM and TTS, flush audio
  V->>W: record spoken portion only
```

Latency record per turn, stored as numbers only:

```ts
interface TurnLatency {
  sessionId: string;
  turnId: string;
  sttFinalMs: number;          // end of speech to final transcript
  llmFirstTokenMs: number;     // t1 - t0
  ttsFirstAudioMs: number;     // t2 - first sentence ready
  totalMs: number;             // t2 - t0: the under-1-second target
  bargedIn: boolean;
  providers: { stt: string; llm: string; tts: string };
}
```

## 6. Sentence chunking rules

- Start TTS at the first sentence boundary (`.`, `?`, `!`) or at a clause boundary after about
  40 characters, whichever comes first, so the first audio is short.
- Remove `[stage directions]` before TTS using the same parser as `splitReply`, and send them to
  the browser as caption events.
- Never split inside a stage direction, a quoted phrase or a number.

## 7. Configuration

Environment variables (secrets) select and authenticate providers; the persona YAML selects voices.
Proposed names, mirroring the existing `AI_TEXT_*` pattern:

| Variable | Example | Purpose |
| --- | --- | --- |
| `VOICE_MODE` | `pipeline` or `s2s` or `off` | Default path |
| `VOICE_STT_PROVIDER` | `deepgram-flux`, `speaches`, `assemblyai` | STT adapter |
| `VOICE_STT_BASE_URL`, `VOICE_STT_API_KEY` | | Endpoint and key |
| `VOICE_TTS_PROVIDERS` | `elevenlabs,kokoro-fastapi` | TTS adapters enabled |
| `VOICE_TTS_<NAME>_BASE_URL`, `VOICE_TTS_<NAME>_API_KEY` | | Per adapter |
| `VOICE_S2S_PROVIDER` | `openai-realtime`, `gemini-live` | Optional S2S adapter |
| `VOICE_TIMEOUT_MS_<STAGE>` | `STT=5000`, `LLM=8000`, `TTS=4000` | Timeouts |
| `VOICE_RETRY_MAX_ATTEMPTS` | `3` | Retries before first byte |
| `VOICE_PERSONAS_FILE` | `/config/personas.yaml` | Persona and voice profiles |
| `VOICE_SESSION_MAX_MINUTES` | `30` | Hard per-session cap |

A missing or invalid provider makes `health()` return `configured: false` with an `issue`, and the
UI says voice is unavailable and offers text, matching the current `/api/health` behaviour.
