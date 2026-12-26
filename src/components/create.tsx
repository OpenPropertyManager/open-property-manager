"use client";

import { FilePlus, House, KeyRound, Plus, Receipt, UserPlus, Wrench, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { useApp } from "@/client/app";
import { AddressDialog } from "@/components/address-dialog";
import { DocumentDialog } from "@/components/document-dialog";
import { LeaseDialog } from "@/components/lease-dialog";
import { LogRepairDialog } from "@/components/log-repair";
import { RentRunDialog } from "@/components/rent-dialogs";
import { ResidentDialog } from "@/components/resident-dialogs";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Key } from "@/i18n/catalog";

type What = "repair" | "renter" | "home" | "lease" | "rent" | "document";
const ITEMS: { what: What; label: Key; text: Key; icon: LucideIcon; tone: string }[] = [
  { what: "repair", label: "new.repair", text: "new.repairText", icon: Wrench, tone: "tint-yellow" },
  { what: "renter", label: "new.renter", text: "new.renterText", icon: UserPlus, tone: "tint-blue" },
  { what: "home", label: "new.home", text: "new.homeText", icon: House, tone: "tint-green" },
  { what: "lease", label: "new.lease", text: "new.leaseText", icon: KeyRound, tone: "tint-purple" },
  { what: "rent", label: "new.rent", text: "new.rentText", icon: Receipt, tone: "tint-green" },
  { what: "document", label: "new.document", text: "new.documentText", icon: FilePlus, tone: "tint-blue" },
];

/** What can be made from anywhere. Things that need a home wait until there is one. */
export function useCreate() {
  const { state } = useApp();
  const [what, setWhat] = useState<What>();
  const close = () => setWhat(undefined);
  const ready: Record<What, boolean> = { repair: state.homes.length > 0, renter: true, home: true, lease: state.homes.length > 0 && state.residents.length > 0, rent: state.leases.length > 0, document: true };
  const dialog = (
    <>
      {what === "repair" && <LogRepairDialog onClose={close} />}
      {what === "renter" && <ResidentDialog onClose={close} />}
      {what === "home" && <AddressDialog onClose={close} />}
      {what === "lease" && <LeaseDialog onClose={close} />}
      {what === "rent" && <RentRunDialog onClose={close} />}
      {what === "document" && <DocumentDialog mode="file" onClose={close} />}
    </>
  );
  return { items: ITEMS.filter((i) => ready[i.what]), open: setWhat, dialog };
}

export function CreateMenu() {
  const { t } = useApp();
  const { items, open, dialog } = useCreate();
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button className="max-xl:w-9 max-xl:px-0" aria-label={t("new.title")}><Plus /><span className="max-xl:hidden">{t("new.title")}</span></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuLabel>{t("new.title")}</DropdownMenuLabel>
          {items.map(({ what, label, text, icon: Icon, tone }) => (
            <DropdownMenuItem key={what} onSelect={() => open(what)} className="gap-3 py-2">
              <span className={`tile ${tone}`}><Icon aria-hidden className="size-4 text-current!" /></span>
              <span className="min-w-0"><span className="block font-medium">{t(label)}</span><span className="block text-xs text-muted-foreground">{t(text)}</span></span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog}
    </>
  );
}

/** The same, as a row of tiles on the overview. */
export function QuickActions() {
  const { t } = useApp();
  const { items, open, dialog } = useCreate();
  return (
    <section aria-label={t("new.title")} className="max-lg:hidden">
      <div className="grid grid-cols-3 gap-3 @4xl/main:grid-cols-6">
        {items.map(({ what, label, icon: Icon, tone }) => (
          <button key={what} type="button" onClick={() => open(what)} className="flex items-center gap-2.5 rounded-xl border bg-card p-2.5 text-left text-sm font-semibold shadow-xs transition-colors outline-none hover:border-primary hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
            <span className={`tile ${tone}`}><Icon aria-hidden className="size-4" /></span>{t(label)}
          </button>
        ))}
      </div>
      {dialog}
    </section>
  );
}
