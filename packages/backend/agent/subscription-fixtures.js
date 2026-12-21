import { afterEach, beforeEach } from "bun:test";
import { components } from "../convex/_generated/api";
import { agent, restoreMocks, setup } from "./fixtures";

const env = {
  SITE_URL: "https://trame.example.org",
  POLAR_SERVER: "sandbox",
  POLAR_ORGANIZATION_TOKEN: "test-token",
  POLAR_WEBHOOK_SECRET: "test-secret",
  POLAR_PRO_PRODUCT_ID: "pro-id",
  POLAR_STUDIO_PRODUCT_ID: "studio-id",
  TRAME_OPENROUTER_KEY: "trame-only",
  TRAME_MONTHLY_USD: "0.20",
  TRAME_WEEKLY_CHAT_USD: "0.10",
  TRAME_WEEKLY_IMAGES_USD: "0.20",
};

export function setupSubscriptions() {
  const optional = [
    "POLAR_TOPUP_SMALL_PRODUCT_ID", "POLAR_TOPUP_MEDIUM_PRODUCT_ID", "POLAR_TOPUP_LARGE_PRODUCT_ID",
    "TRAME_WEEKLY_USD", "TRAME_WEEKLY_STUDIO_USD", "TRAME_MONTHLY_STUDIO_USD",
  ];
  const saved = Object.fromEntries([...Object.keys(env), ...optional].map((key) => [key, process.env[key]]));
  beforeEach(() => {
    Object.assign(process.env, env);
    for (const key of optional) delete process.env[key];
  });
  afterEach(() => {
    restoreMocks();
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}

const iso = (time) => new Date(time).toISOString();
const now = Date.now();
const day = 86_400_000;
const start = now - 14 * day;
const end = start + 31 * day;
const details = {
  id: "sub", customerId: "cust", productId: "pro-id", checkoutId: null,
  createdAt: iso(start), modifiedAt: iso(start), startedAt: iso(start),
  amount: 1499, currency: "eur", recurringInterval: "month", status: "active",
  currentPeriodStart: iso(start), currentPeriodEnd: iso(end),
  cancelAtPeriodEnd: false, endedAt: null, metadata: {},
};

async function subscriber(overrides = {}, http) {
  const fixture = await setup(http);
  const { t, alice } = fixture;
  await t.mutation(components.polar.lib.insertCustomer, { userId: "alice", id: "cust" });
  const update = (patch) => t.mutation(components.polar.lib.updateSubscription, {
    subscription: { ...details, modifiedAt: iso(now), ...patch },
  });
  await update(overrides);
  const usage = async () => (await alice.query(agent.keys.connection, {})).billing.subscription;
  return { ...fixture, usage, update };
}

export { day, end, env, iso, now, start, subscriber };
