import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getInitialsOfString(str: string) {
  return str
    .split(" ")
    .map((word) => word[0])
    .join("");
}

export const telLink = (phone: string) => `tel:${phone.replace(/[^+\d]/g, "")}`;

/** A random id. `crypto.randomUUID` only exists on https, and people also try the app on a plain address in their own network. */
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
