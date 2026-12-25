"use client";

import { usePathname } from "next/navigation";

/** The path without a slash at the end, which static hosting adds. */
export const usePath = () => usePathname().replace(/(.)\/$/, "$1");
