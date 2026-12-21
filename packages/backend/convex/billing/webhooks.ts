import type { WebhookEventHandlers } from "@convex-dev/polar";
import { internal } from "../_generated/api";

type Handler = NonNullable<WebhookEventHandlers["order.paid"] | WebhookEventHandlers["order.refunded"]>;

const recordOrder = async (...[ctx, event]: Parameters<Handler>) => {
  const order = event.data;
  if (order.billing_reason !== "purchase" || order.subscription_id || !order.checkout_id || !order.product_id) return;
  if (event.type === "order.paid" && (!order.paid || order.status !== "paid")) return;
  await ctx.runMutation(internal.billing.orders.record, {
    checkoutId: order.checkout_id, customerId: order.customer_id, productId: order.product_id, orderId: order.id,
    net: order.net_amount, total: order.total_amount, currency: order.currency,
    refunded: order.status === "refunded" ? order.net_amount : order.refunded_amount,
    paidAt: event.type === "order.paid" ? Date.parse(event.timestamp) : undefined,
  });
};

export const orderEvents = { "order.paid": recordOrder, "order.refunded": recordOrder } satisfies WebhookEventHandlers;
