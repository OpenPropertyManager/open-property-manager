import { viewFor } from "@/core/access";
import { balanceOf } from "@/core/rent";
import { dayOf } from "@/core/time";
import type { Lang } from "@/core/types";
import { WorkflowError } from "@/core/workflow";
import type { Member } from "./auth";
import { readState } from "./db/store";
import { runCommand } from "./service";

/**
 * Online payments through Mollie: iDEAL, Bancontact, cards and more. The renter
 * pays on Mollie's own page, so no card or bank details ever reach this app.
 */
export const paymentsOn = () => Boolean(process.env.MOLLIE_API_KEY);

const LOCALE: Record<Lang, string> = { en: "en_GB", nl: "nl_NL", tr: "en_GB" };
type Amount = { currency: string; value: string };
type Payment = { id: string; status: string; amount: Amount; amountRefunded?: Amount; amountChargedBack?: Amount; paidAt?: string; metadata?: { org?: string; invoiceId?: string } | null; _links?: { checkout?: { href: string } } };

async function mollie(path: string, body?: object): Promise<Payment | null> {
  let res: Response;
  try {
    // Another base address is only for tests.
    res = await fetch(`${process.env.MOLLIE_API_URL ?? "https://api.mollie.com"}/v2/payments${path}`, {
      method: body ? "POST" : "GET",
      headers: { authorization: `Bearer ${process.env.MOLLIE_API_KEY}`, "content-type": "application/json" },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new WorkflowError("error.payment");
  }
  if (res.status === 404 && !body) return null;
  if (!res.ok) {
    console.error(`payment provider answered ${res.status}`);
    throw new WorkflowError("error.payment");
  }
  return (await res.json()) as Payment;
}

/** Starts a payment for what is still open on one of the renter's own invoices, and returns the page to pay on. */
export async function startPayment({ org, actor }: Member, invoiceId: unknown): Promise<{ url: string }> {
  if (!paymentsOn() || actor.role !== "tenant") throw new WorkflowError("error.forbidden");
  const view = viewFor((await readState(org)).state, actor);
  const invoice = view.invoices.find((i) => i.id === invoiceId);
  if (!invoice) throw new WorkflowError("error.notFound");
  const cents = balanceOf(invoice);
  if (cents <= 0) throw new WorkflowError("error.status");
  const app = process.env.APP_URL!.replace(/\/$/, "");
  const payment = await mollie("", {
    amount: { currency: "EUR", value: (cents / 100).toFixed(2) },
    description: `${invoice.id} ${view.settings.orgName}`.slice(0, 255),
    redirectUrl: `${app}/dashboard/invoices/view?id=${encodeURIComponent(invoice.id)}&paid=1`,
    webhookUrl: `${app}/api/payments/webhook`,
    metadata: { org, invoiceId: invoice.id },
    locale: LOCALE[view.residents.find((r) => r.id === actor.id)?.lang ?? "en"],
  });
  const url = payment?._links?.checkout?.href;
  if (!url || !/^https?:\/\//.test(url)) throw new WorkflowError("error.payment");
  return { url };
}

/**
 * The provider only sends an id, and anyone can send one. So nothing in the call is trusted: the payment
 * is fetched with our own key. It calls again after a refund or chargeback, and sometimes twice for the same news:
 * the core compares what the provider kept with what is recorded, so only a difference changes the invoice.
 */
export async function settlePayment(id: string): Promise<void> {
  if (!paymentsOn() || !/^tr_\w{1,60}$/.test(id)) return;
  const p = await mollie(`/${id}`);
  if (p?.status !== "paid" || p.id !== id || !p.metadata?.org || !p.metadata.invoiceId) return;
  const inCents = (a?: Amount) => (a ? Math.round(Number(a.value) * 100) : 0);
  const cents = inCents(p.amount);
  if (p.amount.currency !== "EUR" || !(cents > 0)) return;
  const { org, invoiceId } = p.metadata;
  const zone = (await readState(org)).state.settings.timeZone;
  await runCommand({ userId: "payments", org, actor: { role: "manager", id: "payments" } }, {
    type: "payment.online", invoiceId, ref: id, cents, backCents: inCents(p.amountRefunded) + inCents(p.amountChargedBack),
    on: dayOf(p.paidAt ?? new Date().toISOString(), zone), reference: id,
  });
}
