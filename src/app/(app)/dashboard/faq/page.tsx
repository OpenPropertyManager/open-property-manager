"use client";

import { useApp } from "@/client/app";
import { Empty } from "@/components/bits";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function FaqPage() {
  const { t, say, state } = useApp();
  const groups = Object.entries(Object.groupBy(state.entries, (e) => say(e.category)));
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 max-md:gap-5 md:py-6">
      <div className="space-y-3 max-md:space-y-1 md:text-center">
        <span className="hidden md:inline-flex rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-primary">{t("faq.kicker")}</span>
        <h1 className="text-2xl font-bold md:text-4xl md:font-extrabold tracking-tight">{t("faq.title")}</h1>
        <p className="text-sm md:text-lg text-muted-foreground">{t("faq.subtitle")}</p>
      </div>
      {groups.length === 0 ? <Empty>{t("faq.empty")}</Empty> : (
        <Tabs key={groups[0][0]} defaultValue={groups[0][0]}>
          <TabsList className="mb-4 flex h-auto w-full justify-start gap-2 rounded-none border-b bg-transparent pb-3 max-lg:h-auto md:mb-6 md:flex-wrap md:justify-center md:pb-4">
            {groups.map(([c]) => <TabsTrigger key={c} value={c} className="h-11 flex-none rounded-full px-5 py-2.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground dark:data-[state=active]:bg-primary dark:data-[state=active]:text-primary-foreground">{c}</TabsTrigger>)}
          </TabsList>
          {groups.map(([c, list]) => (
            <TabsContent key={c} value={c}>
              <Accordion type="single" collapsible className="space-y-3 md:space-y-4">
                {list!.map((e) => (
                  <AccordionItem key={e.id} value={e.id} className="overflow-hidden rounded-xl border bg-card shadow-sm last:border-b">
                    <AccordionTrigger className="px-4 py-4 text-left text-base md:px-6 md:text-lg font-medium hover:text-primary hover:no-underline">{say(e.question)}</AccordionTrigger>
                    <AccordionContent className="border-t px-4 pt-4 md:px-6 pb-5 text-base leading-relaxed whitespace-pre-wrap text-muted-foreground">{say(e.answer)}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </TabsContent>
          ))}
        </Tabs>
      )}
    </div>
  );
}
