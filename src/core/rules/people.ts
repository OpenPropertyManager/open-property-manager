import { checkRow, MAX_ROWS, validDate } from "../csv";
import { clip, EMAIL, find, image, MAX_PLAN, need, refuse, replace } from "../kit";
import { fitInvoices, leaseStatus, rentersOf } from "../rent";
import { defaultRooms, layoutRooms } from "../rooms";
import { fold } from "../text";
import type { Home, Lease, Resident, State, Task } from "../types";
import { isAbout, type CommandAbout, type Tools } from "./tools";

/** Renters, homes and contractors. */

type PeopleCommand = CommandAbout<"profile" | "onboarding" | "resident" | "residents" | "home" | "asset" | "contractor">;
export const isPeople = isAbout("profile", "onboarding", "resident", "residents", "home", "asset", "contractor");

export function applyPeople(state: State, command: PeopleCommand, { actor, now, today, nextId, done }: Tools): State {
  switch (command.type) {
    case "profile.save":
    case "onboarding.complete": {
      const profile = { phone: need(command.phone, 30), lang: command.lang, contactBy: command.contactBy };
      return done({ residents: replace(state.residents, actor.id, command.type === "profile.save" ? profile : { ...profile, status: "active" }) });
    }

    case "residents.import": {
      if (!command.rows.length || command.rows.length > MAX_ROWS) return refuse("error.import");
      const homes = [...state.homes];
      const leases = [...state.leases];
      const residents = [...state.residents];
      const taken = new Set(residents.filter((r) => r.status !== "moved_out").map((r) => r.email.toLowerCase()));
      for (const row of command.rows) {
        if (checkRow(row, taken)) return refuse("error.import");
        taken.add(row.email.toLowerCase());
        const key = (h: Pick<Home, "street" | "number" | "city">) => fold(`${h.street}|${h.number}|${h.city}`);
        let home = homes.find((h) => key(h) === key(row));
        if (!home) {
          home = { id: `h${nextId()}`, street: row.street, number: row.number, postalCode: row.postalCode, city: row.city, rooms: defaultRooms(), assets: [] };
          homes.push(home);
        }
        const id = `r${nextId()}`;
        if (row.rentCents) leases.push({ id: `L-${nextId()}`, residentId: id, homeId: home.id, start: row.leaseStart, end: "", rentCents: row.rentCents, serviceCents: row.serviceCents ?? 0, depositCents: 0, dueDay: 1 });
        residents.push({ id, name: row.name, email: row.email, phone: row.phone, homeId: home.id, status: "imported", leaseStart: row.leaseStart, lang: row.lang ?? "en", contactBy: "email" });
      }
      return done({ homes, residents, leases });
    }
    case "resident.invite": {
      const r = find(state.residents, command.residentId);
      if (r.status !== "imported" && r.status !== "invited") return refuse("error.status");
      return done({ residents: replace(state.residents, r.id, { status: "invited" }) });
    }
    case "resident.moveOut": {
      const leaving = find(state.residents, command.residentId);
      const on = command.on || today;
      if (!validDate(on)) return refuse("error.dates");
      // With others on the lease, it goes on in the name of the next one.
      const stays = (l: Lease): Lease => {
        const left = rentersOf(l).filter((id) => id !== leaving.id);
        return ends({ ...l, residentId: left[0], coIds: left.slice(1) }, state.residents);
      };
      // When everyone who is left has a last day, the lease ends on the latest one.
      const ends = (l: Lease, people: Resident[]): Lease => {
        const days = rentersOf(l).map((id) => people.find((r) => r.id === id)?.leavingOn);
        const end = days.every(Boolean) ? (days as string[]).sort().at(-1)! : "";
        return end && end >= l.start && (!l.end || l.end > end) ? { ...l, end } : l;
      };
      const changed = (leases: Lease[]) => ({ leases, invoices: leases.reduce((list, l, n) => fitInvoices(list, state.leases[n], l, today, now), state.invoices) });
      const joint = (l: Lease) => rentersOf(l).length > 1 && rentersOf(l).includes(leaving.id) && leaseStatus(l, today) !== "ended";
      if (on > today) {
        // The lease ends on that day; a task reminds the manager to hand over the home and close the account.
        const running = state.leases.some((l) => l.residentId === leaving.id && (!l.end || l.end > on) && l.start > on);
        if (running) return refuse("error.dates");
        const task: Task = { id: `t${nextId()}`, title: { k: "task.moveOut", p: { name: leaving.name } }, due: on, homeId: leaving.homeId, repeat: "none", done: false };
        const residents = replace(state.residents, leaving.id, { leavingOn: on });
        return done({ ...changed(state.leases.map((l) => (joint(l) ? ends(l, residents) : l.residentId === leaving.id && (!l.end || l.end > on) ? { ...l, end: on } : l))), residents, tasks: [...state.tasks, task] });
      }
      // The lease stops too, so the next rent run charges nothing after today.
      const leases = state.leases.map((l) => (joint(l) ? stays(l) : l.residentId === command.residentId && (!l.end || l.end > today) ? { ...l, end: today } : l));
      return done({ residents: replace(state.residents, command.residentId, { status: "moved_out", leavingOn: undefined }), ...changed(leases) });
    }
    // Undoes a mistake. The lease keeps its end date, so rent only continues when a manager changes that.
    case "resident.restore": {
      const r = find(state.residents, command.residentId);
      if (r.status !== "moved_out") return refuse("error.status");
      if (state.residents.some((x) => x.id !== r.id && x.status !== "moved_out" && x.email.toLowerCase() === r.email.toLowerCase())) return refuse("error.emailUsed");
      return done({ residents: replace(state.residents, r.id, { status: "active" }) });
    }
    case "resident.save": {
      const r = command.resident;
      const old = r.id ? find(state.residents, r.id) : undefined;
      const email = need(r.email, 120);
      if (!EMAIL.test(email)) return refuse("error.email");
      if (state.residents.some((x) => x.id !== old?.id && x.status !== "moved_out" && x.email.toLowerCase() === email.toLowerCase())) return refuse("error.emailUsed");
      if (!validDate(r.leaseStart)) return refuse("error.dates");
      find(state.homes, r.homeId);
      // Repairs, leases and invoices belong to the home where they happened.
      if (old && old.homeId !== r.homeId && [state.leases, state.tickets].some((list: { residentId: string }[]) => list.some((x) => x.residentId === old.id) || state.leases.some((l) => rentersOf(l).includes(old.id)))) return refuse("error.homeInUse");
      const fields = { name: need(r.name, 120), email, phone: clip(r.phone, 30), homeId: r.homeId, leaseStart: r.leaseStart, lang: r.lang };
      if (old) return done({ residents: replace(state.residents, old.id, fields) });
      const made: Resident = { id: `r${nextId()}`, ...fields, status: "imported", contactBy: "email" };
      return done({ residents: [...state.residents, made] });
    }
    case "resident.remove": {
      const r = find(state.residents, command.residentId);
      if (r.status === "active" || [state.invoices, state.tickets, state.requests, state.documents].some((list: { residentId?: string }[]) => list.some((x) => x.residentId === r.id)) || state.inspections.some((i) => i.renterIds.includes(r.id))) return refuse("error.inUse");
      return done({ residents: state.residents.filter((x) => x.id !== r.id), leases: state.leases.filter((l) => l.residentId !== r.id || l.coIds?.length).map((l) => (rentersOf(l).includes(r.id) ? { ...l, residentId: rentersOf(l).find((id) => id !== r.id)!, coIds: rentersOf(l).filter((id) => id !== r.id).slice(1) } : l)) });
    }

    case "home.save": {
      const h = command.home;
      const fields = { street: need(h.street, 80), number: need(h.number, 12), postalCode: need(h.postalCode, 12), city: need(h.city, 60) };
      const key = (x: typeof fields) => fold(`${x.street}|${x.number}|${x.city}`);
      if (state.homes.some((x) => x.id !== h.id && key(x) === key(fields))) return refuse("error.homeExists");
      if (!h.id) return done({ homes: [...state.homes, { id: `h${nextId()}`, ...fields, rooms: defaultRooms(), assets: [] }] });
      find(state.homes, h.id);
      return done({ homes: replace(state.homes, h.id, fields) });
    }
    case "home.remove": {
      const h = find(state.homes, command.homeId);
      if ([state.residents, state.leases, state.tickets, state.tasks, state.documents, state.inspections].some((list: { homeId?: string }[]) => list.some((x) => x.homeId === h.id))) return refuse("error.inUse");
      return done({ homes: state.homes.filter((x) => x.id !== h.id) });
    }
    case "home.rooms": {
      const h = find(state.homes, command.homeId);
      if (!command.rooms.length || command.rooms.length > 12) return refuse("error.rooms");
      const rooms = layoutRooms(command.rooms.map((x) => {
        const old = h.rooms.find((y) => y.id === x.id);
        const name = clip(x.name, 40);
        if (!name && !old) return refuse("error.required");
        // An empty name keeps the old one, which may be translated.
        return { id: old?.id ?? `room${nextId()}`, name: name || old!.name };
      }));
      if (new Set(rooms.map((x) => x.id)).size !== rooms.length) return refuse("error.rooms");
      const assets = h.assets.map((a) => (rooms.some((x) => x.id === a.roomId) ? a : { ...a, roomId: rooms[0].id }));
      return done({ homes: replace(state.homes, h.id, { rooms, assets }) });
    }
    case "home.plan":
      find(state.homes, command.homeId);
      return done({ homes: replace(state.homes, command.homeId, { planImage: command.image ? image(command.image, MAX_PLAN) : undefined }) });

    case "asset.save": {
      const h = find(state.homes, command.homeId);
      const a = command.asset;
      if (!h.rooms.some((r) => r.id === a.roomId)) return refuse("error.notFound");
      const saved = { id: a.id ?? `a${nextId()}`, name: need(a.name, 60), detail: clip(a.detail, 160), roomId: a.roomId };
      return done({ homes: replace(state.homes, h.id, { assets: a.id ? replace(h.assets, a.id, saved) : [...h.assets, saved] }) });
    }
    case "asset.remove": {
      const h = find(state.homes, command.homeId);
      return done({ homes: replace(state.homes, h.id, { assets: h.assets.filter((a) => a.id !== command.assetId) }) });
    }

    case "contractor.save": {
      const c = command.contractor;
      if (!c.trades.length) return refuse("error.trade");
      if (!(c.hourlyRate >= 1 && c.hourlyRate <= 500)) return refuse("error.amount");
      const email = clip(c.email ?? "", 120);
      if (email && !EMAIL.test(email)) return refuse("error.email");
      if (c.gasUntil && !validDate(c.gasUntil)) return refuse("error.dates");
      const fields = { email, phone: clip(c.phone ?? "", 30), name: need(c.name, 80), trades: c.trades, gasCertified: c.gasCertified, gasUntil: (c.gasCertified && c.gasUntil) || undefined, roundTheClock: c.roundTheClock, hourlyRate: Math.round(c.hourlyRate) };
      if (c.id) {
        find(state.contractors, c.id);
        return done({ contractors: replace(state.contractors, c.id, fields) });
      }
      return done({
        contractors: [...state.contractors, {
          id: `c${nextId()}`, ...fields, planned: [], freeSlots: ["0-pm", "2-am", "3-pm"],
          visits: 0, firstTimeFixes: 0, ratingSum: 0, ratingCount: 0, archived: false,
        }],
      });
    }
    // Archived, never deleted: repairs and bills keep pointing at a real record.
    case "contractor.archive":
      find(state.contractors, command.contractorId);
      return done({ contractors: replace(state.contractors, command.contractorId, { archived: command.archived }) });
  }
}
