import { validDate } from "../csv";
import { clip, EMAIL, find, need, refuse, replace } from "../kit";
import { nextDue } from "../overview";
import { draftStatement, statementTotal } from "../owners";
import { cleanIban, validIban } from "../rent";
import { validZone } from "../time";
import type { State, Statement, Task } from "../types";
import type { TalkCommand } from "./talk";
import type { CommandAbout, Tools } from "./tools";

/** Owners and their statements, tasks, answers, questions and settings. */

type OfficeCommand = Exclude<CommandAbout<"owner" | "statement" | "task" | "entry" | "request" | "settings">, TalkCommand>;

export function applyOffice(state: State, command: OfficeCommand, { now, today, nextId, done }: Tools): State {
  switch (command.type) {
    case "owner.save": {
      const o = command.owner;
      const old = o.id ? find(state.owners, o.id) : undefined;
      const email = need(o.email, 120).toLowerCase();
      if (!EMAIL.test(email)) return refuse("error.email");
      if (state.owners.some((x) => x.id !== old?.id && x.email === email)) return refuse("error.emailTaken");
      if (!(Number.isInteger(o.feeBp) && o.feeBp >= 0 && o.feeBp <= 5000)) return refuse("error.percent");
      if (!validDate(o.since)) return refuse("error.dates");
      if (command.homeIds.some((id) => !state.homes.some((h) => h.id === id))) return refuse("error.notFound");
      const saved = { id: old?.id ?? `o${nextId()}`, name: need(o.name, 80), email, feeBp: o.feeBp, since: o.since, archived: old?.archived ?? false };
      const homes = state.homes.map((h) => {
        const mine = command.homeIds.includes(h.id);
        return mine === (h.ownerId === saved.id) ? h : { ...h, ownerId: mine ? saved.id : undefined };
      });
      return done({ owners: old ? replace(state.owners, saved.id, saved) : [...state.owners, saved], homes });
    }
    case "owner.archive":
      find(state.owners, command.ownerId);
      return done({ owners: replace(state.owners, command.ownerId, { archived: command.archived }) });

    case "statement.publish": {
      find(state.owners, command.ownerId);
      const { ownerId, month } = command;
      if (!validDate(`${month}-01`) || month > today.slice(0, 7)) return refuse("error.dates");
      if (state.statements.some((s) => s.ownerId === ownerId && s.month >= month)) return refuse("error.statementExists");
      const lines = draftStatement(state, ownerId, month);
      if (!lines.length) return refuse("error.statementEmpty");
      // Someone may have changed a payment while this was on screen.
      if (statementTotal({ lines }) !== command.totalCents) return refuse("error.statementChanged");
      const statement: Statement = { id: `S-${nextId()}`, ownerId, month, at: now, lines };
      return done({ statements: [statement, ...state.statements] });
    }

    case "task.save": {
      const x = command.task;
      const old = x.id ? find(state.tasks, x.id) : undefined;
      if (!validDate(x.due)) return refuse("error.dates");
      if (x.homeId) find(state.homes, x.homeId);
      const saved: Task = { ...old, id: old?.id ?? `t${nextId()}`, title: need(x.title, 120), due: x.due, homeId: x.homeId, repeat: x.repeat, done: false, day: Number(x.due.slice(8)) };
      return done({ tasks: old ? replace(state.tasks, saved.id, saved) : [...state.tasks, saved] });
    }
    case "task.done": {
      const x = find(state.tasks, command.taskId);
      if (x.done) return refuse("error.status");
      return done({ tasks: replace(state.tasks, x.id, x.repeat === "none" ? { done: true, lastDone: today } : { due: nextDue(x.due, x.repeat, today, x.day), lastDone: today }) });
    }
    case "task.remove":
      return done({ tasks: state.tasks.filter((x) => x.id !== command.taskId) });

    case "entry.save": {
      const e = command.entry;
      const saved = {
        id: e.id ?? `k${nextId()}`, category: need(e.category, 40), question: need(e.question, 200), answer: need(e.answer, 1500),
        keywords: e.keywords.map((w) => clip(w, 40)).filter(Boolean).slice(0, 12),
      };
      return done({ entries: e.id ? replace(state.entries, e.id, saved) : [...state.entries, saved] });
    }
    case "entry.remove":
      return done({ entries: state.entries.filter((e) => e.id !== command.entryId) });

    case "request.answer":
      find(state.requests, command.requestId);
      return done({ requests: replace(state.requests, command.requestId, { resolved: true, answer: need(command.answer, 1000) }) });
    case "request.resolve":
      return done({ requests: replace(state.requests, command.requestId, { resolved: command.resolved }) });

    case "settings.save": {
      const s = command.settings;
      const iban = cleanIban(s.iban ?? "");
      if (iban && !validIban(iban)) return refuse("error.iban");
      if (s.timeZone && !validZone(s.timeZone)) return refuse("error.zone");
      const lateFeeCents = s.lateFeeCents ?? 0, lateFeeDays = s.lateFeeDays ?? 14;
      if (!(Number.isInteger(lateFeeCents) && lateFeeCents >= 0 && lateFeeCents <= 50_000 && Number.isInteger(lateFeeDays) && lateFeeDays >= 1 && lateFeeDays <= 90)) return refuse("error.amount");
      const backupEmail = clip(s.backupEmail ?? "", 120);
      if (backupEmail && !EMAIL.test(backupEmail)) return refuse("error.email");
      return done({ settings: { emergencyPhone: clip(s.emergencyPhone ?? "", 40) || undefined, backupEmail: backupEmail || undefined, timeZone: s.timeZone || undefined, lateFeeCents, lateFeeDays, iban, orgName: need(s.orgName, 80), email: need(s.email, 120), phone: need(s.phone, 40), address: need(s.address, 160) } });
    }
  }
}
