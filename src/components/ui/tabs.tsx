"use client";

import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";

import { cn } from "@/lib/utils";

function Tabs({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  );
}

/** `line`: underlined tabs along the top of a card. Without it: a row of pills that filters a list. */
function TabsList({
  className,
  line,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> & { line?: boolean }) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(
        "no-scrollbar -mx-1 flex max-w-full items-center justify-start gap-2 overflow-x-auto p-1",
        line && "mx-0 gap-6 py-0",
        className,
      )}
      {...props}
    />
  );
}

function TabsTrigger({
  className,
  line,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger> & { line?: boolean }) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground hover:bg-accent text-foreground bg-card focus-visible:ring-ring/50 inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50 max-lg:h-11 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        line && "h-12 rounded-none border-0 border-b-2 border-transparent bg-transparent px-0.5 text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=active]:bg-transparent data-[state=active]:text-primary max-lg:h-12",
        className,
      )}
      {...props}
    />
  );
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("flex-1 outline-none", className)}
      {...props}
    />
  );
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
