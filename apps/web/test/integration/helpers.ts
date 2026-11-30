import { prisma } from "@/server/db";
import { getAuth } from "@/server/auth";

let n = 0;
export async function createUser(name = "Student") {
  n += 1;
  const email = `${name.toLowerCase()}-${Date.now()}-${n}@test.local`;
  const res = await getAuth().api.signUpEmail({
    body: { email, password: "correct-horse-battery", name, over18Confirmed: true },
    returnHeaders: true,
  });
  const token = res.headers.get("set-auth-token")!;
  return { id: res.response.user.id, email, token };
}

export function authed(token: string, url: string, init: RequestInit = {}) {
  return new Request(`http://localhost:3000${url}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
  });
}

export async function makePremium(userId: string) {
  await prisma.subscription.upsert({
    where: { userId },
    create: {
      userId,
      plan: "premium",
      status: "active",
      currentPeriodEnd: new Date(Date.now() + 30 * 86400_000),
    },
    update: {
      plan: "premium",
      status: "active",
      currentPeriodEnd: new Date(Date.now() + 30 * 86400_000),
    },
  });
}

export const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
