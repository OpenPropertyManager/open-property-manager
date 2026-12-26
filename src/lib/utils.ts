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
