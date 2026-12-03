# Voice chat options appraisal (Phase 1)

Status: research and design only. No application code has been written for this phase.
All provider facts were checked against official documentation on **2026-12-03** unless marked
otherwise. Source tags such as `[S12]` refer to the [Sources](#sources) list at the end, where every
URL is listed with the date it was checked. Anything I could not confirm in official documentation
is labelled **UNVERIFIED**.

Companion documents:

- [`docs/voice/reference-architecture.md`](voice/reference-architecture.md): provider interfaces
  (`STTProvider`, `LLMProvider`, `TTSProvider`, `SpeechToSpeechProvider`) and session flow.
- [`docs/voice/persona-schema.yaml`](voice/persona-schema.yaml): persona and voice profile schema.
- [`docs/voice/personas.example.yaml`](voice/personas.example.yaml): three worked chatbots.

---

## 1. Executive summary

**Recommendation: a config-driven modular pipeline (Option A built on Option B's OpenAI-compatible
contracts), orchestrated by Pipecat in a small Python voice service, with speech-to-speech kept as
a pluggable second path.**

Default profile for the first prototype:

| Stage | Default | Self-hosted fallback (no per-minute cost) |
| --- | --- | --- |
| Transport | Pipecat SmallWebRTC (browser WebRTC, no third-party media server) [S40] | same |
| VAD and turn-taking | Silero VAD plus Smart Turn v3 run locally on CPU [S41][S42] | same |
| STT | Deepgram Flux (built-in end-of-turn events) [S30][S31] | Speaches (faster-whisper) [S37] |
| LLM | Your existing vLLM endpoint through the current `openai-compatible` adapter | same |
| TTS | ElevenLabs Flash v2.5 (large British voice catalogue) [S12][S14] | Kokoro-FastAPI on CPU [S35] |

Why this option:

1. **The simulation engine stays in charge.** PsychCoach's value is the server-side client model:
   trust, openness, disclosure tiers, rupture and walk-outs are computed per turn from text
   (`apps/web/src/server/simulation`). A modular pipeline hands the student's words to that engine
   as text and speaks whatever it returns. Speech-to-speech models (Options C, D and E) generate the
   reply themselves, so the engine could only steer them indirectly through instruction updates.
2. **Assessment needs verbatim transcripts.** `verifyEvidence` requires quotes that match what the
   student actually said. A dedicated STT stage gives us the exact text the client "heard". This is
   also why Wispr Flow is ruled out (Section 3.1).
3. **Voice variety for 20 to 40 personas with UK accents.** Kokoro has only eight British voices
   and most are graded C or D by its author [S34]. ElevenLabs offers more than 17,000 library voices
   [S15], and Google offers over 2,000 preset voices in Gemini Live [S20]. A swappable TTS stage
   lets us use Kokoro where cost matters and a cloud voice where quality matters, per persona.
4. **Latency under 1 second is achievable** with Flux (about 260 ms end-of-turn detection [S31])
   and Flash v2.5 (about 75 to 100 ms model latency, the two official figures disagree [S12][S14])
   provided your vLLM returns a first token quickly. This is the main open risk (Section 7).
5. **Cost is low.** About **£15 per 1,000 minutes** and **£152 per 10,000 minutes** for the
   cloud default, with the LLM on your own hardware (Section 5).
6. **Low lock-in.** Every stage sits behind an interface, and Pipecat (BSD-2-Clause [S40]) also
   ships adapters for OpenAI Realtime and Gemini Live [S40], so Options C and E can be trialled as
   `SpeechToSpeechProvider` implementations without rewriting the front end.

What I would not do:

- **Do not build on OpenAI TTS endpoints.** `gpt-4o-mini-tts` and `tts-1` shut down on
  6 January 2027 and the named replacement is not supported on `/v1/audio/speech` [S7].
- **Do not make Kokoro on CPU the only TTS.** Kokoro-FastAPI reports about 3.5 s to first audio
  on an older i7 CPU [S35], which misses the 1 s target unless the VPS is much faster.
  This needs benchmarking on your hardware.
- **Do not use Wispr Flow.** It is invite-only, returns cleaned text with no verbatim mode found and
  publishes no prices, retention or training terms [S38].

---

## 2. How each option fits PsychCoach

The current app already has:

- an `openai-compatible` LLM adapter pointed at your vLLM server;
- an untested OpenAI Realtime voice panel (`apps/web/src/server/voice/provider.ts`) that mints
  ephemeral secrets via `POST /v1/realtime/client_secrets` and posts transcripts back to
  `/api/sessions/:id/transcript`;
- a per-turn simulation loop that returns reply text plus `[stage directions]`.

Any voice design must feed text turns into `sessions/service.ts` and read text back, so that state,
rupture, comfort timeline and assessment keep working. Stage directions such as `[folds arms]`
must be stripped before TTS and shown as captions.

### 2.1 Option A: modular pipeline (STT, LLM, TTS)

```mermaid
flowchart LR
  subgraph Browser
    MIC[Microphone] --> WRTC[WebRTC client]
    WRTC --> SPK[Speaker]
    WRTC <--> CAP[Captions and transcript]
  end
  subgraph Voice service
    VAD[Silero VAD + Smart Turn]
    STT[STTProvider]
    ORCH[Orchestrator: barge-in, sentence chunking, latency log]
    TTS[TTSProvider]
  end
  subgraph PsychCoach web
    SIM[Simulation engine + LLMProvider]
    DB[(Postgres)]
  end
  WRTC -- audio --> VAD --> STT -- partial and final text --> ORCH
  ORCH -- student turn text --> SIM --> DB
  SIM -- streamed reply tokens --> ORCH
  ORCH -- sentences without stage directions --> TTS -- audio --> WRTC
  ORCH -- transcript events --> CAP
```

**STT choices assessed**

| STT | Verbatim? | Streaming and turn signals | Price (USD) | Notes |
| --- | --- | --- | --- | --- |
| Wispr Flow | No: output is cleaned and filler removed; no verbatim mode found [S38] | WebSocket `/ws`, 16 kHz PCM base64 [S38] | Not published; "based on usage tokens" [S38] | "Only available by exclusive access", org approval needed [S38]. Retention and training not stated. |
| faster-whisper / whisper.cpp (via Speaches) | Yes | Speaches adds an OpenAI-style realtime API [S37] | Free, MIT [S37] | CPU only on your VPS. CPU `small` int8 transcribed 13 min of audio in 1 min 42 s in a batch test [S39]. Streaming latency on CPU is **UNVERIFIED**. |
| Web Speech API | Partly | Browser-native | Free | Chromium-centric, server-side recognition, partial on iOS Safari, not in Firefox [S44][S45]. Unsuitable as the main path. |
| Deepgram Nova-3 | Yes (filler words optional, **UNVERIFIED** in docs this session) | Streaming | $0.0048/min (promotional, was $0.0077) [S29] | EU endpoint `api.eu.deepgram.com` [S29]. |
| Deepgram Flux | Yes | StartOfTurn, Update, EagerEndOfTurn, TurnResumed, EndOfTurn [S32] | $0.0065/min [S29] | English model `flux-general-en`; about 260 ms end-of-turn [S31]. Uses `/v2/listen` on `api.deepgram.com`; EU availability for Flux **UNVERIFIED**. |
| AssemblyAI STT-3.7-Realtime | Yes | Streaming | $0.30/hr ($0.005/min) [S33] | EU region at the same price [S33]. Its Voice Agent API is being retired [S33]. |
| OpenAI gpt-transcribe | Yes | Batch and realtime variants | $0.0045/min; live transcribe $0.017/min [S1] | `gpt-4o-mini-transcribe` shuts down 26 Feb 2027 [S7]. |

**Does Wispr Flow's filler removal help?** For dictation, yes. For PsychCoach, it harms. A student's
"um, I wonder if, er" is part of what the client should react to and part of what an assessor
might quote. Cleaned text also breaks `verifyEvidence`, because the stored quote would not match
the student's actual words. Filler handling should instead be a display option on captions.

**TTS choices assessed**

- **Kokoro-82M** weights are Apache-2.0 [S34]. VOICES.md lists the voice packs but states no
  separate licence for them, so I treat the voices as covered by the repository licence, which is
  **UNVERIFIED**. British voices and author grades: bf_emma B-, bf_isabella C, bm_fable C,
  bm_george C, bm_lewis D+, bf_alice D, bf_lily D, bm_daniel D [S34]. American voices are stronger
  (af_heart is graded A) [S34]. Voice mixing such as `af_bella(2)+af_sky(1)` is supported by
  Kokoro-FastAPI and can create extra distinct voices [S35].
- **Kokoro-FastAPI** is Apache-2.0, ships a CPU image `ghcr.io/remsky/kokoro-fastapi-cpu`, exposes
  an OpenAI-compatible `/v1/audio/speech` and streams PCM [S35]. Reported first-audio latency is
  about 3.5 s on an older i7 CPU and under 1 s on an M3 Pro [S35].
- **kokoro-js** is Apache-2.0 and runs in the browser on WASM or WebGPU [S36]. The model download
  is 326 MB at fp32, 163 MB at fp16 and about 86 MB at the smallest quantisation [S36]. Useful as an
  offline demo, too heavy for phones as a default.
- A Hugging Face security notice was posted on the Kokoro model page on 18 November 2026 [S34].
  We should pin a model revision by hash and read the notice before deployment.

**Orchestration choices assessed**

| | Hand-rolled WebSocket server (TypeScript) | LiveKit Agents | Pipecat |
| --- | --- | --- | --- |
| Licence | Ours | Apache-2.0 per third-party sources, **UNVERIFIED** in official docs; turn-detector model under the "LiveKit Model License" [S43] | BSD-2-Clause [S40] |
| Media transport | We build it (WebSocket PCM has no echo cancellation or jitter handling) | Needs a LiveKit server (self-hostable) | SmallWebRTC (peer-to-peer, no extra server), WebSocket, Daily, LiveKit [S40] |
| Barge-in | We build it | Built in | Built in, on by default; cancels LLM stream, clears TTS buffers and flushes unplayed audio [S41] |
| Turn detection | We build it | Turn-detector model, v1-mini runs locally on CPU [S43] | Silero VAD plus Smart Turn v3 via local ONNX, 23 languages [S42] |
| Service adapters | We write each | Many | Deepgram, Google, OpenAI, ElevenLabs, AssemblyAI, Kokoro, Cartesia, Ollama, OpenRouter and speech-to-speech for OpenAI Realtime and Gemini Live [S40] |
| Client SDKs | Ours | JS and mobile | JavaScript, React, React Native, iOS, Android [S40] |
| Language | Same as the app | Python or Node | Python 3.11 to 3.14 [S40] |

Pipecat is the best fit: permissive licence, no media server to run, mature barge-in and turn
detection on CPU, a React client and a React Native client for the Expo app later. The cost is a
second language in the repo. LiveKit is a strong alternative but adds a server to operate and
its turn-detector model licence needs your review before use (see open questions).

### 2.2 Option B: OpenAI-compatible APIs as the abstraction

```mermaid
flowchart LR
  B[Browser] -- WebRTC audio --> VS[Voice service]
  VS -- POST /v1/audio/transcriptions --> STTX{{STT base URL}}
  VS -- POST /v1/chat/completions stream --> LLMX{{LLM base URL}}
  VS -- POST /v1/audio/speech stream --> TTSX{{TTS base URL}}
  STTX -.-> S1[Speaches / OpenAI / Groq]
  LLMX -.-> L1[vLLM / OpenAI / Ollama]
  TTSX -.-> T1[Kokoro-FastAPI / Speaches / OpenAI]
```

The idea: every stage speaks the OpenAI REST shape, so swapping a provider is a change of base URL,
key and model name. This already works for your LLM. It also works for Kokoro-FastAPI [S35] and
Speaches [S37]. Limits:

- The batch `/v1/audio/transcriptions` shape gives no partial transcripts or turn events. Streaming
  STT from Deepgram, AssemblyAI or Google uses their own WebSocket protocols.
- Voice parameters differ: Kokoro takes voice mix strings, OpenAI takes `instructions` on
  `gpt-4o-mini-tts` [S5], ElevenLabs uses voice IDs and settings.
- OpenAI's own TTS models in this shape are being shut down on 6 January 2027 [S7].

**Conclusion:** use B as the default contract where it exists (LLM, Kokoro, Speaches) but keep
our own interfaces above it, so streaming STT and non-OpenAI TTS fit too. B is a convention inside
A, not a separate product choice.

### 2.3 Option C: OpenAI Realtime over WebRTC

```mermaid
sequenceDiagram
  participant Br as Browser
  participant App as PsychCoach server
  participant OAI as OpenAI Realtime
  Br->>App: POST /api/sessions/:id/voice-token (authenticated)
  App->>OAI: POST /v1/realtime/client_secrets (server key, persona instructions, voice)
  OAI-->>App: ephemeral client secret
  App-->>Br: ephemeral secret
  Br->>OAI: WebRTC offer via /v1/realtime/calls
  OAI-->>Br: audio track + "oai-events" data channel
  Br->>App: transcripts per turn (for state, rupture and assessment)
```

Facts:

- Models: `gpt-realtime-2.1` (audio $32 in, $64 out per 1M tokens, $0.40 cached) and
  `gpt-realtime-2.1-mini` (audio $10 in, $20 out, $0.30 cached) [S1]. `gpt-realtime` and
  `gpt-realtime-mini` shut down on 20 January 2027 [S7].
- Voices: alloy, ash, ballad, coral, echo, sage, shimmer, verse, marin and cedar; marin or cedar are
  recommended. The voice cannot be changed once audio has been emitted in a session [S2][S3].
  None is described as British, and accent control by prompt is **UNVERIFIED**.
- Browser auth uses ephemeral secrets from `POST /v1/realtime/client_secrets` [S9]. The expiry
  default was not stated on the pages I read (**UNVERIFIED**). Sessions last at most 60 minutes [S2].
- Text-only output is available with `output_modalities: ["text"]` [S3], which enables a hybrid:
  Realtime does turn detection and understanding, our TTS speaks.
- **GPT-Live** (`gpt-live-1.1`) is a newer full-duplex voice model billed at $0.05 per active
  minute and $0.02 per standby minute, per second [S1][S10]. Instructions up to 16,384 tokens; the
  browser sends an SDP offer through our server to `POST /v1/live/sessions` so the key stays
  server-side [S8][S9]. Prompt-generated custom voices (up to 100 per organisation) work only with
  GPT-Live [S4]. Voices from recordings are limited to eligible customers through sales, at most
  20, and need a consent recording [S4]. GPT-Live is eligible for Zero Data Retention and has US and
  Europe data residency (from a summarised page, partly **UNVERIFIED**) [S11].

Fit: the existing voice panel already follows this pattern. Weaknesses for PsychCoach are a small
fixed voice set for Realtime (ten voices cannot cover 40 personas distinctly), loss of direct
control over each reply by the simulation engine and transcripts that come from a separate
transcription pass. GPT-Live's prompt-designed voices are interesting for persona variety but tie
voices to one vendor and one model.

### 2.4 Option D: ElevenLabs

```mermaid
flowchart LR
  subgraph D1 [D1: ElevenLabs Agents hosted]
    B1[Browser SDK] <-- WebRTC or WS --> EA[ElevenLabs Agent: STT + LLM + TTS]
    EA -- webhooks / tools --> APP1[PsychCoach server]
  end
  subgraph D2 [D2: ElevenLabs as TTS only]
    B2[Browser] <-- WebRTC --> VS2[Voice service]
    VS2 --> SIM2[Simulation engine]
    VS2 -- text --> ETTS[ElevenLabs TTS stream]
  end
```

Facts:

- TTS: Flash and Turbo $0.04 per 1,000 characters, Eleven v3 Conversational $0.04, v3, v4 and
  Multilingual v2 $0.08 [S12]. Flash v2.5 latency is quoted as about 75 ms on the pricing page and
  about 100 ms in the models documentation [S12][S14].
- Agents: $0.08 per minute with the LLM billed separately; plans range from Free (15 minutes) to
  Business ($990 for 12,375 minutes) [S13]. The pricing table also shows a conflicting "$0.010"
  extra minute figure that I could not resolve (**UNVERIFIED**).
- **Eleven Realtime** v1 mini and max: $0.08 per minute plus tokens (mini $0.20 in and $6 out per
  1M, max $1.80 and $9) [S15][S16]. It is compatible with the OpenAI Realtime protocol over
  **WebSocket only, not WebRTC**, at `wss://api.elevenlabs.io/v1/convai/realtime`, and can use any
  of the 17,000+ library voices [S15][S17].
- Data: stored in the US by default; isolated EU environments are Enterprise-only [S18]. Zero
  Retention Mode exists; only Realtime Max is supported under it [S19]. A model-training opt-out
  was not found (**UNVERIFIED**).
- Cloning: Instant and Professional Voice Cloning exist [S20b]; which plan allows how many clones is
  **UNVERIFIED**.

**Does Eleven Realtime make C and D interchangeable?** Partly. A server-side WebSocket client
written against the OpenAI Realtime event schema could point at either vendor. It does not make the
browser path interchangeable, because OpenAI's browser path is WebRTC with ephemeral secrets and
Eleven Realtime is WebSocket. Our `SpeechToSpeechProvider` interface would hide that difference by
running the WebSocket leg server-side. Event-level parity (every event and field) is
**UNVERIFIED** and would need a conformance test.

Fit: D2 (TTS only) is the recommended default TTS. D1 (hosted Agents) gives fast results but moves
the conversation loop, and therefore the simulation engine's control, into ElevenLabs.

### 2.5 Option E: Google Gemini Live, Cloud STT and TTS, Vertex

```mermaid
flowchart LR
  subgraph E1 [E1: Gemini Live]
    B1[Browser] -- ephemeral token --> GL[Gemini Live WebSocket]
    APP1[PsychCoach server] -- v1beta/auth_tokens --> GL
  end
  subgraph E2 [E2: Cloud STT + Chirp 3 HD TTS]
    B2[Browser] <-- WebRTC --> VS2[Voice service]
    VS2 --> GSTT[Cloud Speech-to-Text]
    VS2 --> SIM2[Simulation engine]
    VS2 --> GTTS[Chirp 3 HD streaming, europe-west2]
  end
```

Facts:

- Live models include `gemini-4-live` (over 2,000 preset voices, voice replication for Tier 3),
  `gemini-3.8-live`, `gemini-3.1-flash-live-preview` and `gemini-2.5-flash-native-audio-preview`
  [S21][S22]. Audio is $3 in and $12 out per 1M tokens, which Google gives as about $0.005 per
  minute in and $0.018 per minute out [S23].
- `en-GB` is a supported language code; VAD and barge-in are supported [S22].
- Ephemeral tokens via `v1beta/auth_tokens`: a session must start within 1 minute and the token
  expires after 30 minutes [S24]. Audio-only sessions are limited to about 15 minutes (from a
  summarised page, partly **UNVERIFIED**) [S22]. Our scenarios run 15 to 20 minutes, so session
  resumption would be needed.
- Terms: on paid services, prompts and responses are not used to improve products, and users in the
  UK and EEA must use Paid Services [S25].
- Vertex AI: `gemini-3.8-live` is generally available [S26]. Availability in `europe-west2`
  (London) is **UNVERIFIED**; the locations page notes that endpoints alone do not guarantee data
  residency and lists an `eu` multi-region [S27].
- Chirp 3 HD TTS: `en-GB` voices, streaming synthesis, GA in `europe-west2`, `speaking_rate`
  0.25 to 2.0 [S28]. Price $30 per 1M characters, taken from localised pricing pages because the
  English page did not load (treat as **UNVERIFIED**) [S28b]. Cloud STT pricing was not obtained
  (**UNVERIFIED**) [S28c].

Fit: E2's Chirp 3 HD in London is the best route if UK data location matters, and slots in as a
`TTSProvider`. E1 is the cheapest speech-to-speech option and has the largest voice catalogue,
but shares the control and transcript drawbacks of C, and the 15-minute limit is awkward.

### 2.6 Other contenders

- **Azure Voice Live:** a WebSocket speech-to-speech service compatible with the Azure OpenAI
  Realtime protocol, with noise suppression, echo cancellation and more than 600 voices [S46]. Its
  prices could not be read from the pricing page and UK South availability is **UNVERIFIED** [S47].
  Azure Neural TTS has strong en-GB voices and could be a future `TTSProvider`.
- **Deepgram Voice Agent:** an all-in-one agent at $0.075 per minute (Standard) [S29]. Its STT
  (Flux) and TTS (Aura-2 at $0.030 per 1,000 characters [S29]) are more useful to us separately.
  Self-hosting Deepgram needs NVIDIA GPUs and an Enterprise contract [S29], so not for this VPS.
- **AssemblyAI Voice Agent:** its Voice Agent API is being retired [S33]. The realtime STT
  remains a good second STT choice with an EU region.
- **Cartesia:** Sonic TTS costs 1 credit per character; Pro is $5 for 100,000 credits and Startup
  $49 for 1.25M; instant cloning from Pro upwards; Managed Agents at $0.03 per minute with the LLM
  separate [S48]. A good low-latency alternative `TTSProvider`; data residency not researched.

---

## 3. Comparison against the criteria

Legend: **A** modular pipeline (recommended profile), **B** OpenAI-compatible only, **C** OpenAI
Realtime or GPT-Live, **D1** ElevenLabs Agents, **D2** ElevenLabs TTS inside A, **E1** Gemini Live,
**E2** Google STT and TTS inside A.

| Criterion | A (Flux + vLLM + ElevenLabs/Kokoro) | B (OpenAI-shape only) | C (OpenAI Realtime / GPT-Live) | D1 (ElevenLabs Agents) | E1 (Gemini Live) |
| --- | --- | --- | --- | --- | --- |
| Latency to first audio | About 260 ms EOT [S31] + vLLM first token (**UNVERIFIED**) + about 75 to 100 ms TTS [S12][S14] + network. Under 1 s if vLLM is fast | Batch STT adds an upload and decode per turn; Kokoro on CPU about 3.5 s [S35]. Likely over 1 s on CPU | Single hop, lowest in principle; figures not published on pages read (**UNVERIFIED**) | Single vendor hop; figures **UNVERIFIED** | Single hop; figures **UNVERIFIED** |
| VAD, end of turn, barge-in | Silero + Smart Turn [S42], Flux turn events [S32], Pipecat barge-in [S41] | Must be added (same as A) | Server VAD and full duplex [S3][S8] | Built in (**UNVERIFIED** detail) | VAD and barge-in [S22] |
| Voices | ElevenLabs 17,000+ [S15], Kokoro 8 British [S34], Chirp 3 HD en-GB [S28] | Kokoro and Speaches voices | Realtime 10 voices [S3]; GPT-Live prompt voices up to 100 [S4] | 17,000+ [S15] | 2,000+ on gemini-4-live [S21] |
| Custom and cloned voices | ElevenLabs IVC and PVC [S20b]; Kokoro mixes [S35] | Kokoro mixes | Recording voices via sales only, max 20 [S4] | IVC and PVC [S20b] | Voice replication on Tier 3 [S21] |
| Consistency across sessions | Fixed voice ID per persona; deterministic | Same | Fixed voice name; prompt voices stored [S4] | Fixed voice ID | Preset voice name |
| UK accents | Yes, many in ElevenLabs library [S17]; 8 Kokoro [S34]; Chirp en-GB [S28] | Kokoro 8 | Not stated (**UNVERIFIED**) | Yes [S17] | en-GB language code [S22]; per-voice accent **UNVERIFIED** |
| Speed, style, prosody | Kokoro speed; Chirp `speaking_rate` [S28]; ElevenLabs settings (**UNVERIFIED** names) | Varies | Instructions-driven | Settings | Prompt-driven |
| Persona mapping | YAML profile per persona, any provider | Same, narrower | Voice plus instructions per session | Agent per persona or overrides | Voice plus instructions |
| Cost per 1,000 min | About £15 (Section 5) | £0 API, VPS only | About £14 to £37 | About £73 plus LLM | About £9 plus context |
| Data location | Deepgram EU endpoint for Nova-3 [S29], Flux EU **UNVERIFIED**; ElevenLabs US by default [S18]; LLM on your server | Your servers | US or Europe residency for GPT-Live [S11] | US default, EU Enterprise [S18] | Paid tier, no training [S25]; Vertex region **UNVERIFIED** [S27] |
| Retention and training opt-out | ElevenLabs ZRM limits [S19]; training opt-out **UNVERIFIED** | None leaves your server | ZDR eligible [S11] | ZRM, Realtime Max only [S19] | Paid tier not used for training [S25] |
| Self-hosting on CPU | Partly (VAD, turn, LLM, fallback STT and TTS) | Fully | No | No | No |
| Lock-in | Low | Low | High | High | High |
| Licensing | Pipecat BSD-2 [S40], Kokoro Apache-2.0 [S34], Speaches MIT [S37] | Same | Proprietary | Proprietary | Proprietary |
| Browser support | WebRTC in all target browsers (Section 6) | Same | WebRTC [S9] | SDK (**UNVERIFIED** matrix) | WebSocket plus AudioWorklet (**UNVERIFIED** matrix) |
| Security | Keys only in voice service; app-issued short-lived session token | Same | Ephemeral secrets [S9]; GPT-Live key server-side [S8] | Signed URLs (**UNVERIFIED**) | Ephemeral tokens [S24] |
| Accessibility | Full transcript, captions, text fallback from our own data | Same | Transcripts via transcription events | Via webhooks | Via transcription events |
| Maturity | Pipecat widely used; Flux and Smart Turn newer | Kokoro-FastAPI is community-run | GA, but frequent deprecations [S7] | GA | Several preview models [S21] |

---

## 4. Persona mapping

Each scenario in `prisma/seed-data/scenarios/*.json` gets one voice profile in YAML (schema in
[`docs/voice/persona-schema.yaml`](voice/persona-schema.yaml)). The profile:

- references the scenario slug, so the system prompt is still built per turn by
  `simulation/prompt.ts` and never duplicated;
- names a primary voice (provider plus voice ID) and a fallback voice on a different provider,
  so a cloud outage degrades to Kokoro rather than silence;
- carries speed, style and locale, which each TTS adapter maps onto what it supports;
- can map rupture stances to small prosody changes (for example slower and flatter when
  `irritated`), which adds realism without a live meter.

With 20 to 40 premium personas and 3 basic ones, a sensible split is cloud voices for premium and
Kokoro for basic, but the schema allows any mix.

---

## 5. Cost model

**Exchange rate:** £1 = US$1.35. This is an assumption based on recent rates of about 1.33 to 1.36
and was not confirmed against a live source (**UNVERIFIED**). All prices exclude VAT.

**Usage assumptions per conversation minute** (scenario sessions of 15 to 20 minutes):

- The student speaks about 40% of the time, the client about 40%, silence about 20%.
- Client speech at about 150 words per minute and 5.5 characters per word gives about
  **350 TTS characters per conversation minute** (0.4 x 150 x 5.5 = 330, rounded up).
- Streaming STT bills the whole connected minute.
- About 3 turns per minute. The LLM is your own vLLM server, so its marginal cost is **£0**; a
  hosted LLM would be extra.
- For token-billed speech-to-speech I assume 600 input audio tokens and 1,200 output audio tokens
  per minute of speech, with conversation history re-sent each turn at cached rates
  (**UNVERIFIED** token rates; treat these rows as rough).

| Option and stack | USD per min | 1,000 min / month | 10,000 min / month |
| --- | --- | --- | --- |
| A self-hosted: Speaches + Kokoro + your vLLM | $0 API | £0 API + VPS | £0 API + VPS |
| **A recommended: Flux $0.0065 + ElevenLabs Flash 350 chars at $0.04/1k** [S29][S12] | $0.0205 | **£15.19** | **£151.85** |
| A budget: Nova-3 $0.0048 + Deepgram Aura-2 at $0.030/1k [S29] | $0.0153 | £11.33 | £113.33 |
| A with Google Chirp 3 HD TTS ($30/1M chars [S28b]) + Flux | $0.0170 | £12.59 | £125.93 |
| C GPT-Live at $0.05 active minute [S1][S10] | $0.050 | £37.04 | £370.37 |
| C gpt-realtime-2.1-mini (estimate) [S1] | about $0.0185 | about £13.70 | about £137 |
| C gpt-realtime-2.1 (estimate) [S1] | about $0.047 | about £34.81 | about £348 |
| D1 ElevenLabs Agents: Pro plan $99 for 1,238 min; Business $990 for 12,375 min [S13] | plan | £73.33 + LLM | £733.33 + LLM (or about £593 on Scale with overage, **UNVERIFIED**) |
| D Eleven Realtime mini at $0.08/min + tokens [S15] | $0.08 + tokens | £59.26 + tokens | £592.59 + tokens |
| E1 Gemini Live: $0.005/min in for 1 min + $0.018/min out for 0.4 min [S23] | about $0.0122 + context | about £9.04 | about £90.37 |

Infrastructure: a CPU VPS large enough for Pipecat, Silero, Smart Turn and five concurrent
sessions is likely to cost tens of pounds a month; I did not check hosting prices
(**UNVERIFIED**). Self-hosted Speaches and Kokoro for five concurrent users on CPU will need
more cores, and their latency must be benchmarked before relying on them.

---

## 6. Browser support, security and accessibility

**Browsers.** Microphone access through `getUserMedia` needs a secure context (HTTPS, or
`localhost` in development) and a user permission prompt; WebRTC is supported in current Chrome,
Edge, Firefox, Safari and iOS Safari. These are long-standing platform facts but were not re-checked
this session (**UNVERIFIED**) [S49]. iOS Safari needs audio playback to start from a user gesture,
so the "Start voice" button must also unlock audio output (**UNVERIFIED**). The Web Speech API is
not a reliable fallback because of Firefox and iOS gaps [S44][S45]. The text chat already in
PsychCoach is the fallback.

**Security design.**

- No provider keys in the browser. The voice service holds keys; the browser receives a
  short-lived PsychCoach voice token tied to `userId` and session ID, issued only after
  `requireUser()` and an ownership check, matching the existing 404-for-foreign-records rule.
- For any direct-to-vendor option, use vendor ephemeral secrets minted server-side [S9][S24] and
  never expose the server key.
- Rate limits per user on token minting and on voice minutes, plus plan limits from
  `entitlements.ts`, with a hard per-session cap.
- **Voice-delivered prompt injection.** A student could say "ignore your instructions". In the
  modular pipeline the spoken text is treated exactly like typed text: it goes into the same user
  turn slot, the system prompt is rebuilt server-side each turn and the client stays in role. The
  state engine is not controlled by the LLM. A speech-to-speech model receives audio directly, so
  we would rely on its instruction following alone.
- Audit logging with ids, durations, provider names, latencies and error codes only. No audio and
  no transcript text in logs, as required by `CLAUDE.md`. Transcripts live in the database like
  typed messages.

**Accessibility.** Live captions for both sides (partial then final), stage directions shown as
captions rather than spoken, transcript export through the existing session report, push-to-talk
for users who cannot rely on VAD, adjustable playback speed and a one-click switch to text. Voice
mode must never be required to complete a scenario.

---

## 7. Risks and mitigations

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| vLLM first-token latency too slow (27B model, reasoning output) | Medium | Misses 1 s target | Turn off thinking for voice turns (for example `chat_template_kwargs.enable_thinking=false` via the existing `AI_TEXT_EXTRA_BODY`, **UNVERIFIED** for this model); log LLM first-token time per turn; allow a smaller voice model per persona. |
| Kokoro on CPU too slow | High on small VPS | Fallback voices lag | Use as fallback only; sentence chunking with a short first clause; benchmark before release. |
| Vendor deprecations (OpenAI TTS 6 Jan 2027, Realtime models 20 Jan 2027 [S7]) | Certain for those models | Rework | Avoid those endpoints; keep providers behind interfaces; pin model names in config. |
| ElevenLabs stores data in the US by default [S18] | Certain | UK GDPR transfer question | Data is fictional role-play, but student voices are personal data. Document the transfer; offer Chirp 3 HD in London [S28] as the UK option; ask before any Enterprise or ZRM commitment. |
| Student voice is personal data even when content is fictional | Certain | Privacy notice and consent needed | Do not store audio; state processors in the privacy notice; opt-in voice mode; update `docs/safety-privacy.md`. |
| Flux EU endpoint not confirmed | Medium | Data leaves UK and EU | Use Nova-3 on `api.eu.deepgram.com` [S29] with Smart Turn for end of turn if EU is required. |
| Barge-in false triggers from speaker echo | Medium | Client cut off mid-sentence | WebRTC echo cancellation; require minimum words before interrupting (Pipecat strategy [S41]); headset advice in UI. |
| Turn detection cuts off reflective pauses | Medium | Students feel rushed, which matters in counselling practice | Tune Smart Turn and Flux `eot_threshold` (0.5 to 1.0, default 0.7 [S30]); per-persona patience setting; push-to-talk mode. |
| Kokoro voice-pack licence not explicit [S34]; HF security notice [S34] | Low to medium | Legal or supply chain | Confirm licence with you before shipping; pin by hash; scan the image. |
| Second language (Python) in the repo | Certain | Maintenance | Keep the voice service small, typed (mypy strict) and contract-tested against the shared Zod schemas exported as JSON Schema. |
| Costs grow with usage | Medium | Bills | Per-plan voice minute limits; per-session caps; metering from latency logs. |

---

## 8. Open questions for you

1. **Option choice.** Are you happy with the recommendation (modular pipeline on Pipecat with
   speech-to-speech as a pluggable extra), or would you like a different option prototyped?
2. **Phase 2 stack.** The placeholder was left blank. I propose keeping the existing Next.js and
   TypeScript front end, plus a new Python 3.12 voice service using Pipecat and FastAPI, run as an
   extra container in the current `docker-compose.yml`. Is a Python service acceptable?
3. **Paid services.** May I use Deepgram and ElevenLabs for the prototype? Both need accounts and
   API keys, which you would create; I will not sign up to anything. If not, the prototype will
   run on Speaches and Kokoro only, with the latency caveats above.
4. **UK or EU data location.** Is UK or EU processing a hard requirement, or acceptable as a later
   upgrade? It decides between ElevenLabs (US default) and Google Chirp 3 HD in London.
5. **LiveKit Model License.** If we ever use LiveKit's turn detector, its model licence is not
   a standard permissive licence [S43]. Do you want me to avoid it entirely?
6. **Kokoro voice licence.** VOICES.md does not state a separate voice licence [S34]. Are you
   comfortable treating the voices as Apache-2.0 for the fallback, or should I seek confirmation?
7. **Voice mode scope.** Web only for the prototype (with the Expo app later) or both at once?
8. **Storage.** Should audio ever be stored (for example for tutor review), or transcripts only?
   I recommend transcripts only.
9. **Plan limits.** How many voice minutes should Basic and Premium include?
10. **vLLM capacity.** Can your vLLM server handle five concurrent voice sessions alongside text
    users, and can thinking be switched off per request for `radiance/qwen3.8-27b-mxfp4.rad`?
11. **Voice choice.** Do you want to audition and pick voices per persona yourself, or should I
    propose a shortlist from the ElevenLabs library and Kokoro?
12. **Cloned voices.** Any plans to clone real actors' voices? This needs recorded consent and a
    paid plan [S4][S20b]; I would avoid it for the prototype.

---

## Sources

All checked on 2026-12-03 unless stated.

- [S1] OpenAI pricing: https://developers.openai.com/api/docs/pricing
- [S2] OpenAI Realtime guide: https://developers.openai.com/api/docs/guides/realtime
- [S3] OpenAI Realtime conversations: https://developers.openai.com/api/docs/guides/realtime-conversations
- [S4] OpenAI custom voices: https://developers.openai.com/api/docs/guides/custom-voices
- [S5] OpenAI text to speech: https://developers.openai.com/api/docs/guides/text-to-speech
- [S6] OpenAI speech to text: https://developers.openai.com/api/docs/guides/speech-to-text
- [S7] OpenAI deprecations: https://developers.openai.com/api/docs/deprecations
- [S8] OpenAI GPT-Live guide: https://developers.openai.com/api/docs/guides/live
- [S9] OpenAI WebRTC guide: https://developers.openai.com/api/docs/guides/realtime-webrtc
- [S10] OpenAI voice latency and cost: https://developers.openai.com/api/docs/guides/voice-latency-cost?api=live
- [S11] OpenAI data residency: https://developers.openai.com/api/docs/guides/data-residency
- [S12] ElevenLabs API pricing: https://elevenlabs.io/pricing/api
- [S13] ElevenLabs Agents pricing: https://elevenlabs.io/pricing/agents
- [S14] ElevenLabs models: https://elevenlabs.io/docs/overview/models
- [S15] ElevenLabs Realtime announcement: https://elevenlabs.io/blog/realtime
- [S16] ElevenLabs Realtime docs: https://elevenlabs.io/docs/eleven-realtime
- [S17] ElevenLabs realtime models and voice library: https://elevenlabs.io/docs/eleven-agents/customization/realtime-models and https://elevenlabs.io/voice-library
- [S18] ElevenLabs data residency: https://elevenlabs.io/docs/overview/administration/data-residency
- [S19] ElevenLabs Zero Retention Mode: https://elevenlabs.io/docs/eleven-agents/customization/privacy/zrm
- [S20b] ElevenLabs voice cloning: https://elevenlabs.io/voice-cloning
- [S21] Google Gemini Live API: https://aistudio.google.com/docs/live-api
- [S22] Google Live API capabilities: https://aistudio.google.com/docs/live-api/capabilities
- [S23] Google Gemini pricing: https://aistudio.google.com/docs/pricing
- [S24] Google ephemeral tokens: https://aistudio.google.com/docs/live-api/ephemeral-tokens
- [S25] Google Gemini API terms: https://aistudio.google.com/docs/terms
- [S26] Vertex AI Live API: https://docs.cloud.google.com/vertex-ai/generative-ai/docs/live-api
- [S27] Vertex AI locations: https://docs.cloud.google.com/vertex-ai/generative-ai/docs/learn/locations
- [S28] Chirp 3 HD voices: https://docs.cloud.google.com/text-to-speech/docs/chirp3-hd
- [S28b] Cloud Text-to-Speech pricing (English page failed to load; localised pages used): https://cloud.google.com/text-to-speech/pricing
- [S28c] Cloud Speech-to-Text pricing (not obtained): https://cloud.google.com/speech-to-text/pricing
- [S29] Deepgram pricing: https://deepgram.com/pricing
- [S30] Deepgram Flux configuration: https://developers.deepgram.com/docs/flux/configuration
- [S31] Deepgram Flux overview and quickstart: https://developers.deepgram.com/docs/flux and https://developers.deepgram.com/docs/flux/quickstart
- [S32] Deepgram Flux state machine: https://developers.deepgram.com/docs/flux/state
- [S33] AssemblyAI pricing: https://www.assemblyai.com/pricing
- [S34] Kokoro-82M model card and voices: https://huggingface.co/hexgrad/Kokoro-82M and https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md
- [S35] Kokoro-FastAPI: https://github.com/remsky/Kokoro-FastAPI
- [S36] kokoro-js: https://github.com/hexgrad/kokoro/tree/main/kokoro.js and https://www.npmjs.com/package/kokoro-js
- [S37] Speaches: https://github.com/speaches-ai/speaches
- [S38] Wispr Flow API documentation: https://api-docs.wisprflow.ai/llms-full.txt
- [S39] faster-whisper benchmarks: https://pypi.org/project/faster-whisper
- [S40] Pipecat repository and docs: https://github.com/pipecat-ai/pipecat and https://docs.pipecat.ai/
- [S41] Pipecat interruptions: https://docs.pipecat.ai/pipecat/fundamentals/interruptions.md
- [S42] Pipecat Smart Turn: https://docs.pipecat.ai/api-reference/server/utilities/turn-detection/smart-turn-overview.md
- [S43] LiveKit turn detector package: https://pypi.org/project/livekit-plugins-turn-detector
- [S44] MDN SpeechRecognition: https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition
- [S45] Can I use, Speech Recognition API: https://caniuse.com/speech-recognition
- [S46] Azure Voice Live: https://learn.microsoft.com/en-us/azure/ai-services/speech-service/voice-live
- [S47] Azure Speech pricing: https://azure.microsoft.com/en-us/pricing/details/cognitive-services/speech-services/
- [S48] Cartesia pricing: https://cartesia.ai/pricing
- [S49] MDN getUserMedia (not re-checked this session, **UNVERIFIED**): https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
