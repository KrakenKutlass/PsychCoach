import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { getEntitlements } from "@/server/entitlements";
import { listScenarioDTOs, getPublishedScenario, getScenarioRuntime } from "@/server/scenarios";
import { completeSession, createSession, getSessionDetail } from "@/server/sessions/service";
import { getAssessmentForUser } from "@/server/assessment/service";
import { createVoiceSession } from "@/server/voice/service";
import * as loginRoute from "@/app/api/admin/login/route";
import * as scenarioRoute from "@/app/api/admin/scenarios/[id]/route";
import * as scenariosRoute from "@/app/api/admin/scenarios/route";
import * as planVoiceRoute from "@/app/api/admin/plan-voice/route";
import { createUser, ctx, makePremium } from "./helpers";

const ORIGIN = "http://localhost:3001";
let cookie: string;

function adminReq(path: string, method = "GET", body?: unknown) {
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers: { "content-type": "application/json", origin: ORIGIN, cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function scenarioId(slug: string) {
  return (await prisma.scenario.findUniqueOrThrow({ where: { slug } })).id;
}

async function patch(slug: string, body: Record<string, unknown>) {
  const id = await scenarioId(slug);
  return scenarioRoute.PATCH(adminReq(`/api/admin/scenarios/${id}`, "PATCH", body), ctx(id));
}

const start = (userId: string, slug: string, mode: "TEXT" | "VOICE" = "TEXT") =>
  createSession(userId, {
    scenarioId: slug,
    interactionMode: mode,
    acknowledgedTrainingNotice: true,
  });

beforeAll(async () => {
  process.env.APP_MODE = "admin";
  process.env.ADMIN_USERNAME = "admin";
  process.env.ADMIN_PASSWORD = "a-long-lan-only-password";
  const res = await loginRoute.POST(
    new Request(`${ORIGIN}/api/admin/login`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN },
      body: JSON.stringify({ username: "admin", password: "a-long-lan-only-password" }),
    }),
    undefined as never,
  );
  cookie = res.headers.get("set-cookie")!.split(";")[0]!;
});

afterEach(async () => {
  // Settings are global; never leak them into other test files.
  await prisma.scenarioSettings.deleteMany();
  await prisma.appSetting.deleteMany();
});

afterAll(() => {
  delete process.env.APP_MODE;
  delete process.env.ADMIN_USERNAME;
  delete process.env.ADMIN_PASSWORD;
});

describe("scenario settings from the admin panel", () => {
  it("lists every scenario with its defaults and the plan voice switches", async () => {
    const res = await scenariosRoute.GET(adminReq("/api/admin/scenarios"), undefined as never);
    expect(res.status).toBe(200);
    const body = await res.json();
    const reluctant = body.scenarios.find((s: { slug: string }) => s.slug === "reluctant-client");
    expect(reluctant.settings).toMatchObject({
      accessTier: "premium",
      visible: true,
      voiceEnabled: true,
    });
    expect(reluctant.changed.accessTier).toBe(false);
    expect(body.planVoice.free.enabled).toBe(true);
  });

  it("moves a Member scenario to Trial so Free users can start it, then resets to default", async () => {
    const u = await createUser("TrialUser");
    await expect(start(u.id, "reluctant-client")).rejects.toMatchObject({ status: 402 });

    expect((await patch("reluctant-client", { accessTier: "free", note: "Open day" })).status).toBe(
      200,
    );
    const ent = await getEntitlements(u.id);
    const list = await listScenarioDTOs({}, ent.limits);
    expect(list.find((s) => s.slug === "reluctant-client")).toMatchObject({
      accessTier: "free",
      locked: false,
    });
    await expect(start(u.id, "reluctant-client")).resolves.toMatchObject({ status: "ACTIVE" });

    const reset = await patch("reluctant-client", { accessTier: null });
    expect((await reset.json()).scenario.settings.accessTier).toBe("premium");

    const entry = await prisma.adminAuditEntry.findFirstOrThrow({
      where: { action: "scenario.settings_updated", note: "Open day" },
    });
    expect(entry.details).toMatchObject({
      scenario: "reluctant-client",
      before: { accessTier: "premium" },
      after: { accessTier: "free" },
    });
  });

  it("hides a scenario from students while existing sessions stay readable", async () => {
    const u = await createUser("Hidden");
    await makePremium(u.id);
    const s = await start(u.id, "inner-critic");
    await patch("inner-critic", { visible: false });
    const ent = await getEntitlements(u.id);
    expect((await listScenarioDTOs({}, ent.limits)).some((x) => x.slug === "inner-critic")).toBe(
      false,
    );
    await expect(getPublishedScenario("inner-critic")).rejects.toMatchObject({ status: 404 });
    await expect(getSessionDetail(u.id, s.id)).resolves.toMatchObject({ id: s.id });
  });

  it("cannot make a scenario visible that was withheld for professional review", async () => {
    const id = await scenarioId("inner-critic");
    await prisma.scenario.update({ where: { id }, data: { published: false } });
    try {
      expect((await patch("inner-critic", { visible: true })).status).toBe(409);
    } finally {
      await prisma.scenario.update({ where: { id }, data: { published: true } });
    }
  });

  it("switches live voice off for one scenario", async () => {
    const u = await createUser("VoiceScenario");
    await makePremium(u.id);
    const text = await start(u.id, "inner-critic");
    await patch("inner-critic", { voiceEnabled: false });
    await expect(start(u.id, "inner-critic", "VOICE")).rejects.toMatchObject({
      code: "voice_not_available",
    });
    const voice = await createVoiceSession(u.id, text.id, null);
    expect(voice).toMatchObject({ available: false, reason: "scenario_disabled" });
  });

  it("switches voice off for a whole plan", async () => {
    const u = await createUser("VoicePlan");
    await makePremium(u.id);
    expect((await getEntitlements(u.id)).limits.monthlyVoiceMinutes).toBeGreaterThan(0);
    const res = await planVoiceRoute.PUT(
      adminReq("/api/admin/plan-voice", "PUT", { free: true, premium: false }),
      undefined as never,
    );
    expect(res.status).toBe(200);
    expect((await getEntitlements(u.id)).limits.monthlyVoiceMinutes).toBe(0);
    await expect(start(u.id, "inner-critic", "VOICE")).rejects.toMatchObject({
      code: "voice_not_included",
    });
    expect(
      await prisma.adminAuditEntry.count({ where: { action: "plan.voice_updated" } }),
    ).toBeGreaterThan(0);
  });

  it("turns guided practice on for a non-beginner scenario and walk-outs off", async () => {
    const u = await createUser("Guided");
    await makePremium(u.id);
    const s = await start(u.id, "reluctant-client");
    expect((await getSessionDetail(u.id, s.id)).guidedAvailable).toBe(false);
    await patch("reluctant-client", { guidedEnabled: true, ruptureTolerance: "off" });
    expect((await getSessionDetail(u.id, s.id)).guidedAvailable).toBe(true);
    const row = await prisma.session.findUniqueOrThrow({ where: { id: s.id } });
    const rt = await getScenarioRuntime(row.scenarioId, row.scenarioVersion);
    expect(rt.config.rupture.tolerance).toBe("off");
  });

  it("skips the feedback report when feedback is switched off", async () => {
    const u = await createUser("NoFeedback");
    const s = await start(u.id, "anxious-student");
    await patch("anxious-student", { feedbackEnabled: false });
    const done = await completeSession(u.id, s.id);
    expect(done.assessmentStatus).toBe("SKIPPED");
    expect(await getAssessmentForUser(u.id, s.id)).toMatchObject({
      status: "SKIPPED",
      report: null,
    });
  });

  it("rejects an empty change and requires admin access", async () => {
    expect((await patch("anxious-student", {})).status).toBe(400);
    delete process.env.APP_MODE;
    try {
      expect((await patch("anxious-student", { voiceEnabled: false })).status).toBe(404);
    } finally {
      process.env.APP_MODE = "admin";
    }
  });
});
