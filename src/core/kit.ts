import type { Key } from "@/i18n/catalog";

/** Small helpers every rule uses. */
export class WorkflowError extends Error {
  constructor(readonly key: Key) {
    super(key);
  }
}
export const refuse = (key: Key): never => {
  throw new WorkflowError(key);
};
export const clip = (s: string, max: number) => String(s ?? "").trim().slice(0, max);
export const need = (s: string, max: number) => clip(s, max) || refuse("error.required");
export const replace = <T extends { id: string }>(list: T[], id: string, patch: Partial<T>) => list.map((x) => (x.id === id ? { ...x, ...patch } : x));
export const find = <T extends { id: string }>(list: T[], id: string): T => list.find((x) => x.id === id) ?? refuse("error.notFound");
export const isAmount = (cents: number, max = 10_000_000) => Number.isInteger(cents) && cents >= 0 && cents <= max;

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** A picture inside the data itself: a photo in the chat, or a floor plan. */
export const MAX_PHOTO = 400_000;
export const MAX_PLAN = 700_000;
const IMAGE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;
export const image = (data: string, max: number) => (data.length <= max && IMAGE.test(data) ? data : refuse("error.image"));
