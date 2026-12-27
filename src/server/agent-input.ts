import { z } from "zod";
import type { AgentInput } from "@/core/agent";
import type { Text } from "@/core/types";
import { isKey, type Key } from "@/i18n/catalog";
import { MAX_PHOTO } from "@/core/workflow";

/** In the demo the browser sends the conversation, so everything in it is checked and kept small. */
const id = z.string().max(40);
const text: z.ZodType<Text> = z.lazy(() =>
  z.union([z.string().max(2000), z.object({ k: z.custom<Key>((k) => typeof k === "string" && isKey(k)), p: z.record(z.string().max(20), z.union([text, z.number()])).optional() })]),
);
const IMAGE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;
const trade = z.enum(["plumbing", "heating", "electrical", "locks", "general"]);
const draft = z.union([
  z.object({
    kind: z.literal("repair"), topic: z.string().max(40), title: text, description: z.string().max(2500), trade, urgency: z.enum(["emergency", "urgent", "routine"]),
    why: text, needsGasCertificate: z.boolean(), roomId: id.optional(), elsewhere: z.boolean().optional(), severityAsked: z.boolean().optional(), ready: z.boolean(),
  }),
  z.object({ kind: z.literal("dispute"), invoiceId: id, reason: z.string().max(500), ready: z.boolean() }),
]);

export const AgentInputSchema = z.object({
  text: z.string().trim().min(1).max(1000),
  choice: z.string().max(60).optional(),
  photo: z.string().max(MAX_PHOTO).regex(IMAGE).optional(),
  earlierPhoto: z.string().max(MAX_PHOTO).regex(IMAGE).optional(),
  ticket: z.object({
    title: text.optional(), trade: trade.optional(), urgency: z.enum(["emergency", "urgent", "routine"]).optional(), slotId: id.optional(), visitOn: z.string().max(10).optional(),
    id, status: z.enum(["intake", "awaiting_approval", "offered", "accepted", "awaiting_tenant", "closed"]), draft: draft.nullable(), description: text.optional(), invoiceId: id.optional(),
    messages: z.array(z.object({ id: z.number(), at: z.string().max(40), from: z.enum(["tenant", "agent", "manager"]), text })).max(60),
  }),
  home: z.object({
    id, street: z.string().max(120), number: z.string().max(20), postalCode: z.string().max(20), city: z.string().max(80), at: z.object({ x: z.number(), y: z.number() }),
    rooms: z.array(z.object({ id, name: text, x: z.number(), y: z.number(), w: z.number(), h: z.number() })).max(20),
    assets: z.array(z.object({ id, name: text, detail: text, roomId: id })).max(40),
  }),
  resident: z.object({
    id, name: z.string().max(120), email: z.literal(""), phone: z.literal(""), homeId: id, status: z.enum(["imported", "invited", "active", "moved_out"]),
    leaseStart: z.string().max(40), lang: z.enum(["en", "nl"]), contactBy: z.enum(["email", "phone"]),
  }),
  entries: z.array(z.object({ id, category: text, question: text, answer: text, keywords: z.array(z.string().max(60)).max(30) })).max(60),
  invoices: z.array(z.object({
    id, residentId: id, month: z.string().regex(/^\d{4}-\d{2}$/), due: z.string().regex(/^\d{4}-\d{2}-\d{2}/), status: z.enum(["open", "paid", "disputed", "cancelled"]),
    lines: z.array(z.object({ label: text, cents: z.number().int() })).max(20), remindedAt: z.array(z.string().max(40)).max(50),
  })).max(24),
}) satisfies z.ZodType<AgentInput>;
