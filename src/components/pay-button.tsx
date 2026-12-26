"use client";

import { CreditCard, Loader2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { AppError, call } from "@/client/backends";
import { Button } from "@/components/ui/button";
import { balanceOf } from "@/core/rent";
import type { Invoice } from "@/core/types";
import { payPath } from "@/lib/paths";

/** Only there when renters can really pay online, or practise it in the demo. */
export function PayButton({ invoice }: { invoice: Invoice }) {
  const { t, session } = useApp();
  const [leaving, setLeaving] = useState(false);
  if (invoice.status !== "open" || balanceOf(invoice) <= 0) return null;
  if (session?.mode === "demo") return <Button asChild><Link href={payPath(invoice.id)}><CreditCard />{t("payo.pay")}</Link></Button>;
  if (!session?.payments) return null;
  return (
    <Button
      disabled={leaving}
      onClick={async () => {
        setLeaving(true);
        try {
          window.location.assign((await call<{ url: string }>("/api/payments", { method: "POST", body: JSON.stringify({ invoiceId: invoice.id }) })).url);
        } catch (e) {
          toast.error(t(e instanceof AppError ? e.key : "error.payment"));
          setLeaving(false);
        }
      }}
    >{leaving ? <Loader2 className="animate-spin" /> : <CreditCard />}{t("payo.pay")}</Button>
  );
}
