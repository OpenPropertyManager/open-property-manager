"use client";

import { TriangleAlert } from "lucide-react";
import { useApp } from "@/client/app";
import type { Message } from "@/core/types";
import { pictureUrl } from "@/lib/paths";
import { cn, telLink } from "@/lib/utils";

/** `mine` decides the side and colour, so renter and manager each see their own words on the right. */
export function MessageBubble({ message, mine, name }: { message: Message; mine: boolean; name: string }) {
  const { t, say, time, state, lang } = useApp();
  const phone = state.settings.emergencyPhone;
  const danger = message.tone === "danger";
  return (
    <div className={cn("flex w-full", mine ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl p-4 shadow-sm md:max-w-[75%]",
          mine ? "rounded-tr-sm bg-primary text-primary-foreground" : "rounded-tl-sm border border-border bg-card text-foreground",
          danger && "border-destructive bg-red-50 text-red-950 dark:bg-red-950 dark:text-red-50",
        )}
      >
        <p className={cn("mb-1 flex items-center gap-1.5 text-xs font-medium", mine ? "opacity-90" : "text-muted-foreground", danger && "text-red-800 dark:text-red-200")}>
          {danger && <TriangleAlert aria-hidden className="h-3.5 w-3.5" />}
          {name}{danger ? ` · ${t("chat.safety")}` : message.tone === "update" ? ` · ${t("chat.update")}` : ""}
          <span className="font-normal">{time(message.at)}</span>
        </p>
        <div className="leading-relaxed break-words whitespace-pre-wrap">{say(message.text)}</div>
        {message.steps && (
          danger ? (
            <ol className="mt-2 list-decimal space-y-1 pl-5 font-medium">{message.steps.map((s, i) => <li key={i}>{say(s)}</li>)}</ol>
          ) : (
            <ul className="mt-2 list-disc space-y-1 pl-5">{message.steps.map((s, i) => <li key={i}>{say(s)}</li>)}</ul>
          )
        )}
        {danger && phone && <p className="mt-2 font-medium">{t("chat.callUs")} <a className="tap whitespace-nowrap underline underline-offset-4" href={telLink(phone)}>{phone}</a></p>}
        {/* eslint-disable-next-line @next/next/no-img-element -- local data URL, nothing to optimise */}
        {message.photo && <img src={pictureUrl(message.photo, lang)} alt={t("chat.photoAlt")} className="mt-3 max-h-64 rounded-lg" />}
      </div>
    </div>
  );
}
