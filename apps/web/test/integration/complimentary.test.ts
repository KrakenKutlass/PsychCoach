import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { getEntitlements } from "@/server/entitlements";
import { syncComplimentaryPremium } from "../../../../prisma/complimentary";
import { createUser } from "./helpers";

afterEach(() => {
  delete process.env.COMPLIMENTARY_PREMIUM_EMAILS;
});

describe("complimentary premium", () => {
  it("grants Premium at registration to listed emails only", async () => {
    const email = `listed-${Date.now()}@utopia.test`;
    process.env.COMPLIMENTARY_PREMIUM_EMAILS = `someone@else.test, ${email.toUpperCase()}`;
    const res = await (await import("@/server/auth")).getAuth().api.signUpEmail({
      body: { email, password: "correct-horse-battery", name: "Listed", over18Confirmed: true },
    });
    expect((await getEntitlements(res.user.id)).plan).toBe("premium");
    const other = await createUser("Unlisted");
    expect((await getEntitlements(other.id)).plan).toBe("free");
  });

  it("grants existing accounts on deploy and revokes when removed, without touching paid subscriptions", async () => {
    const a = await createUser("ExistingA");
    const paid = await createUser("Paying");
    await prisma.subscription.create({
      data: {
        userId: paid.id,
        plan: "premium",
        status: "active",
        providerSubscriptionId: `sub_${paid.id}`,
        currentPeriodEnd: new Date(Date.now() + 86400_000),
      },
    });

    const r1 = await syncComplimentaryPremium(
      prisma,
      `${a.email},${paid.email},nobody-${Date.now()}@utopia.test`,
    );
    expect(r1.pendingRegistration).toBe(1);
    expect((await getEntitlements(a.id)).plan).toBe("premium");
    expect(
      (await prisma.subscription.findUniqueOrThrow({ where: { userId: paid.id } })).status,
    ).toBe("active");

    // Idempotent on redeploy.
    const again = await syncComplimentaryPremium(prisma, `${a.email},${paid.email}`);
    expect(again.granted).toBe(0);

    await syncComplimentaryPremium(prisma, "");
    expect((await getEntitlements(a.id)).plan).toBe("free");
    expect((await getEntitlements(paid.id)).plan).toBe("premium");
  });
});
