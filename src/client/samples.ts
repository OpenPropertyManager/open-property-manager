import { iban, officeOf, Sheet, type Sender } from "@/core/sheet";
import { PAGE, type Picture } from "@/core/pdf";
import { addressOf } from "@/core/text";
import { addDays, dayOf } from "@/core/time";
import type { Bill, FileRef, Home, Lang, State } from "@/core/types";
import { formatDate, formatMoney, formatMonth } from "@/i18n/catalog";
import { samplePath } from "@/lib/paths";

/**
 * The files in the sample data. PDF files are written here, from the sample
 * records themselves, so names, dates and amounts always match the screens.
 * Every company, person and number is made up, and every file says so.
 */
export const isSample = (id: string) => id.startsWith("sample-");

const PICTURE = /^sample-([\w-]+)$/;
const get = async (name: string) => {
  const res = await fetch(samplePath(name));
  if (!res.ok) throw new Error(name);
  return res.blob();
};
const picture = async (name: string): Promise<Picture> => ({ bytes: new Uint8Array(await (await get(`${name}.jpg`)).arrayBuffer()), width: 960, height: 720 });

/** Each company has its own colour and address, so their papers look like they come from different places. */
const COMPANY: Record<string, Omit<Sender, "name"> & { iban: string }> = {
  c1: { color: "#0f6b8f", tagline: "Plumbing and drains", lines: ["Kadeweg 11, Waterstad", "office@devries.example", "020 555 0111", "VAT NL000000001B01"], iban: "NL00DEMO0000000111" },
  c2: { color: "#a4361d", tagline: "Water · heating · ventilation", lines: ["Industrieweg 8, Waterstad", "planning@installations.example", "020 555 0122", "VAT NL000000002B01"], iban: "NL00DEMO0000000122" },
  c4: { color: "#6b5b12", tagline: "Repairs around the house", lines: ["Molenpad 31, Waterstad", "hallo@klusenco.example", "06 5555 0144", "VAT NL000000004B01"], iban: "NL00DEMO0000000144" },
  c6: { color: "#17694a", tagline: "Boilers and thermostats", lines: ["Noorderlaan 2, Waterstad", "service@bakkerclimate.example", "020 555 0166", "VAT NL000000006B01"], iban: "NL00DEMO0000000166" },
};

type Kit = { state: State; lang: Lang; L: (en: string, nl: string) => string; money: (cents: number) => string; date: (iso: string) => string; day: (iso: string) => string };
const VAT = 0.21;
const net = (cents: number) => Math.round(cents / (1 + VAT));

const company = ({ state, L }: Kit, id: string): Sender => {
  const c = COMPANY[id];
  const dutch: Record<string, string> = { c1: "Loodgieter en riool", c2: "Water · verwarming · ventilatie", c4: "Klussen in en om het huis", c6: "Ketels en thermostaten" };
  return { ...c, lines: c.lines.map((l) => l.replace("VAT", L("VAT", "Btw"))), tagline: L(c.tagline!, dutch[id]), name: state.contractors.find((x) => x.id === id)?.name ?? "" };
};
const save = (sheet: Sheet, { L }: Kit) => sheet.save(L("Example for the demo. People, companies and numbers are made up.", "Voorbeeld voor de demo. Personen, bedrijven en nummers zijn verzonnen."), L("Page", "Pagina"));
const homeOf = (state: State, id?: string): Home => state.homes.find((h) => h.id === id) ?? state.homes[0];
const place = (h?: Home) => (h ? `${addressOf(h)}, ${h.postalCode} ${h.city}` : "");

/** What was done, without the price. The last line takes what is left of the total. */
const WORK: Record<string, { hours: number; rate: number; callOut: number; part: [string, string]; done: [string, string] }> = {
  b1: { hours: 1, rate: 6200, callOut: 2500, part: ["Cartridge for basin mixer, 35 mm, with seals", "Binnenwerk wastafelmengkraan 35 mm, met afdichting"], done: ["Basin tap in the bathroom dripped. New cartridge fitted, aerator cleaned of limescale and tested under pressure.", "Wastafelkraan in de badkamer druppelde. Nieuw binnenwerk geplaatst, perlator ontkalkt en onder druk getest."] },
  b2: { hours: 1, rate: 7100, callOut: 3000, part: ["Circulation pump 15-60, with gaskets", "Circulatiepomp 15-60, met pakkingen"], done: ["Boiler showed fault E09: no water flow. Pump replaced, system filled to 1.7 bar and all radiators bled.", "Ketel gaf storing E09: geen doorstroming. Pomp vervangen, installatie gevuld tot 1,7 bar en alle radiatoren ontlucht."] },
  b3: { hours: 4, rate: 8400, callOut: 3500, part: ["Press joint 22 mm, plasterboard, filler, paint and vent", "Perskoppeling 22 mm, gipsplaat, vulmiddel, verf en ventiel"], done: ["Ceiling opened, leaking joint replaced, dried for one afternoon, closed and painted. As in our quote.", "Plafond geopend, lekkende koppeling vervangen, een middag gedroogd, gesloten en geschilderd. Volgens onze offerte."] },
  b4: { hours: 1, rate: 4800, callOut: 0, part: ["Bearing set and filter for bathroom fan", "Lagerset en filter voor badkamerventilator"], done: ["Fan taken down, cleaned, new bearings fitted. Measured afterwards: 52 m³ per hour.", "Ventilator gedemonteerd, schoongemaakt, nieuwe lagers geplaatst. Daarna gemeten: 52 m³ per uur."] },
};

function lines({ L, money }: Kit, id: string, total: number) {
  const w = WORK[id];
  const labour = w.hours * w.rate;
  const rest = net(total) - labour - w.callOut;
  if (rest < 0) return [[L("Work and materials", "Werk en materiaal"), "1", money(net(total)), money(net(total))]];
  return [
    ...(w.callOut ? [[L("Call-out", "Voorrijkosten"), "1", money(w.callOut), money(w.callOut)]] : []),
    [L("Labour, per hour", "Arbeid, per uur"), String(w.hours), money(w.rate), money(labour)],
    [L(...w.part), "1", money(rest), money(rest)],
  ];
}
const totals = ({ L, money }: Kit, total: number): [string, string][] => [[L("Total before VAT", "Totaal zonder btw"), money(net(total))], [L("VAT 21%", "Btw 21%"), money(total - net(total))], [L("Total", "Totaal"), money(total)]];

function bill(kit: Kit, b: Bill) {
  const { state, L, date, day } = kit;
  const from = company(kit, b.contractorId);
  const job = state.tickets.find((t) => t.id === b.ticketId);
  const title = `${L("Invoice", "Factuur")} ${b.reference}`;
  const sheet = new Sheet(title, kit.lang, from);
  sheet.p(`${state.settings.orgName}\n${state.settings.address}`);
  sheet.gap(16);
  sheet.title(title);
  sheet.facts([
    [L("Invoice date", "Factuurdatum"), date(b.at)], [L("Pay before", "Betalen voor"), date(addDays(day(b.at), 30))],
    [L("Your reference", "Uw kenmerk"), b.ticketId], [L("Work address", "Werkadres"), place(homeOf(state, job?.homeId))],
  ]);
  sheet.h(L("What we did", "Wat we hebben gedaan"));
  sheet.p(L(...WORK[b.id].done));
  sheet.gap(10);
  sheet.table([L("Description", "Omschrijving"), L("Number", "Aantal"), L("Price", "Prijs"), L("Amount", "Bedrag")], lines(kit, b.id, b.cents), [5, 1, 1.4, 1.4], totals(kit, b.cents));
  sheet.note(L(`Please pay within 30 days to ${iban(COMPANY[b.contractorId].iban)}, with invoice number ${b.reference}. One year warranty on parts and labour.`, `Graag binnen 30 dagen betalen op ${iban(COMPANY[b.contractorId].iban)}, met factuurnummer ${b.reference}. Eén jaar garantie op onderdelen en arbeid.`));
  return save(sheet, kit);
}

const PAPERS: Record<string, (kit: Kit) => Promise<Uint8Array<ArrayBuffer>> | Uint8Array<ArrayBuffer>> = {
  async "quote-ceiling"(kit) {
    const { state, L, date, day } = kit;
    const job = state.tickets.find((t) => t.id === "T-100");
    const on = addDays(day(job?.createdAt ?? new Date().toISOString()), 3);
    const total = 64000;
    const sheet = new Sheet(L("Quote 26-0318", "Offerte 26-0318"), kit.lang, company(kit, "c2"));
    sheet.p(`${state.settings.orgName}\n${state.settings.address}`);
    sheet.gap(16);
    sheet.title(L("Quote 26-0318", "Offerte 26-0318"), L("Leak above the bathroom ceiling", "Lekkage boven het badkamerplafond"));
    sheet.facts([[L("Date", "Datum"), date(on)], [L("Valid until", "Geldig tot en met"), date(addDays(on, 30))], [L("Work address", "Werkadres"), place(homeOf(state, job?.homeId))], [L("Your reference", "Uw kenmerk"), "T-100"]]);
    sheet.h(L("What we found", "Wat we hebben gevonden"));
    sheet.p(L("The stain grows when the shower upstairs is used. With a moisture meter we measured 78% next to the pipe and 14% at the wall. A joint in the 22 mm hot water pipe is leaking.", "De vlek groeit als de douche boven wordt gebruikt. Met een vochtmeter maten we 78% naast de leiding en 14% bij de muur. Een koppeling in de warmwaterleiding van 22 mm lekt."));
    sheet.gap(8);
    sheet.pictures([{ picture: await picture("ceiling"), caption: L("Bathroom ceiling on the day of our visit", "Badkamerplafond op de dag van ons bezoek") }]);
    sheet.h(L("What we will do", "Wat we gaan doen"));
    sheet.list([L("Open the ceiling, about 60 by 60 cm", "Plafond openen, ongeveer 60 bij 60 cm"), L("Replace the joint and test the pipe at 6 bar", "Koppeling vervangen en de leiding testen op 6 bar"), L("Dry the space with a fan, and measure again", "Ruimte drogen met een ventilator en opnieuw meten"), L("Close, fill and paint the ceiling, and fit a vent", "Plafond sluiten, plamuren en schilderen, en een ventiel plaatsen")]);
    sheet.gap(8);
    sheet.table([L("Description", "Omschrijving"), L("Number", "Aantal"), L("Price", "Prijs"), L("Amount", "Bedrag")], lines(kit, "b3", total), [5, 1, 1.4, 1.4], totals(kit, total));
    sheet.p(L("Not included: damage we can only see once the ceiling is open. We call you first if that happens.", "Niet inbegrepen: schade die we pas zien als het plafond open is. We bellen u dan eerst."), { size: 9, color: "#5b6779" });
    return save(sheet, kit);
  },

  async "report-boiler"(kit) {
    const { state, L, date } = kit;
    const job = state.tickets.find((t) => t.id === "T-102");
    const sheet = new Sheet(L("Service report", "Servicerapport"), kit.lang, company(kit, "c6"));
    sheet.title(L("Service report: boiler", "Servicerapport: ketel"), place(homeOf(state, job?.homeId)));
    sheet.facts([[L("Visit", "Bezoek"), date(job?.updatedAt ?? new Date().toISOString())], [L("Your reference", "Uw kenmerk"), "T-102"], [L("Boiler", "Ketel"), L("Combi boiler, 28 kW, from 2019", "Combiketel, 28 kW, uit 2019")], [L("Fault code", "Storingscode"), L("E09: no water flow", "E09: geen doorstroming")]]);
    sheet.pictures([{ picture: await picture("boiler"), caption: L("Display when we arrived", "Scherm bij aankomst") }]);
    sheet.h(L("Measured", "Gemeten"));
    sheet.table([L("What", "Wat"), L("Before", "Voor"), L("After", "Na"), L("Normal", "Normaal")], [
      [L("Water pressure (bar)", "Waterdruk (bar)"), "0.6", "1.7", "1.5 – 2.0"], [L("Flow (litres per minute)", "Doorstroming (liter per minuut)"), "0", "14", "> 10"],
      [L("Supply temperature (°C)", "Aanvoertemperatuur (°C)"), "21", "62", "55 – 70"], [L("Carbon monoxide in exhaust (ppm)", "Koolmonoxide in rookgas (ppm)"), "–", "31", "< 100"],
    ], [3, 1, 1, 1.2]);
    sheet.h(L("Advice", "Advies"));
    sheet.list([L("Check the pressure again in two weeks. It may drop a little.", "Controleer de druk over twee weken opnieuw. Die kan iets dalen."), L("The expansion vessel is original. Plan a replacement within two years.", "Het expansievat is nog origineel. Plan vervanging binnen twee jaar.")]);
    return save(sheet, kit);
  },

  "fuse-box"(kit) {
    const { state, L } = kit;
    const home = homeOf(state, "h4");
    const sheet = new Sheet(L("Fuse box", "Meterkast"), kit.lang, officeOf(state));
    sheet.title(L("Fuse box: which group is what", "Meterkast: welke groep is wat"), place(home));
    sheet.table([L("Group and what is on it", "Groep en wat erop zit"), L("Fuse", "Zekering"), L("Cable", "Kabel")], [
      [L("1. Lights: living room and hallway", "1. Verlichting: woonkamer en gang"), "B16", "1.5 mm²"], [L("2. Lights: bedroom and bathroom", "2. Verlichting: slaapkamer en badkamer"), "B16", "1.5 mm²"], [L("3. Kitchen outlets", "3. Contactpunten keuken"), "B16", "2.5 mm²"],
      [L("4. Oven", "4. Oven"), "B16", "2.5 mm²"], [L("5. Living room outlets, window side", "5. Contactpunten woonkamer, raamkant"), "B16", "2.5 mm²"], [L("6. Washing machine", "6. Wasmachine"), "B16", "2.5 mm²"], [L("7. Bedroom outlets", "7. Contactpunten slaapkamer"), "B16", "2.5 mm²"],
    ], [5, 1, 1.2]);
    sheet.note(L("Everything is behind one 30 mA residual current device. The junction box of group 5 is behind the radiator under the window.", "Alles zit achter één aardlekschakelaar van 30 mA. De lasdoos van groep 5 zit achter de radiator onder het raam."));
    return save(sheet, kit);
  },

  "gas-check"(kit) {
    const { state, L, date } = kit;
    const d = state.documents.find((x) => x.id === "D-2");
    const sheet = new Sheet(L("Gas safety check", "Gaskeuring"), kit.lang, company(kit, "c2"));
    sheet.title(L("Gas safety check", "Gaskeuring"), place(homeOf(state, d?.homeId)));
    sheet.facts([[L("Checked on", "Gekeurd op"), date(d?.at ?? new Date().toISOString())], [L("Valid until", "Geldig tot en met"), d?.expires ? date(d.expires) : "–"], [L("Report number", "Rapportnummer"), "DEMO-0417"], [L("Checked by", "Gekeurd door"), L("Gas engineer, certificate DEMO-22", "Gasmonteur, certificaat DEMO-22")]]);
    sheet.table([L("Check", "Controle"), L("Measured", "Gemeten"), L("Limit", "Grens"), L("Result", "Uitslag")], [
      [L("Pipes tested for leaks (mbar in 5 minutes)", "Leidingen getest op lekken (mbar in 5 minuten)"), "0", "0", L("Good", "Goed")], [L("Gas pressure (mbar)", "Gasdruk (mbar)"), "25.2", "20 – 30", L("Good", "Goed")],
      [L("Carbon monoxide in exhaust (ppm)", "Koolmonoxide in rookgas (ppm)"), "28", "100", L("Good", "Goed")], [L("Carbon monoxide in the room (ppm)", "Koolmonoxide in de ruimte (ppm)"), "0", "9", L("Good", "Goed")],
      [L("Exhaust pipe fixed and closed", "Rookgasafvoer vast en gesloten"), L("Yes", "Ja"), L("Yes", "Ja"), L("Good", "Goed")], [L("Carbon monoxide alarm works", "Koolmonoxidemelder werkt"), L("Yes", "Ja"), L("Yes", "Ja"), L("Good", "Goed")],
    ], [4, 1.2, 1.2, 1]);
    sheet.note(L("Approved. The installation is safe to use. Have it checked again before the date above.", "Goedgekeurd. De installatie is veilig te gebruiken. Laat hem opnieuw keuren voor de datum hierboven."));
    return save(sheet, kit);
  },

  "energy-label"(kit) {
    const { state, L, date, day } = kit;
    const d = state.documents.find((x) => x.id === "D-4");
    const sheet = new Sheet(L("Energy label", "Energielabel"), kit.lang, { name: L("Energy label for homes", "Energielabel woningen"), lines: [L("Adviser: DEMO-118", "Adviseur: DEMO-118"), L("Number: DEMO-90417", "Nummer: DEMO-90417")], color: "#1f7a3d" });
    sheet.title(place(homeOf(state, "h1")), L("Apartment, second floor, 68 m², built in 1931", "Appartement, tweede verdieping, 68 m², gebouwd in 1931"));
    const scale: [string, string][] = [["A++", "#0b7a3b"], ["A+", "#2f9a43"], ["A", "#58b947"], ["B", "#b7cf36"], ["C", "#f3e233"], ["D", "#f6b52c"], ["E", "#ee8a2b"], ["F", "#e55b2a"], ["G", "#d9292b"]];
    scale.forEach(([name, color], i) => {
      const y = sheet.y + i * 23;
      const w = 96 + i * 21;
      sheet.pdf.shape([[56, y], [56 + w, y], [56 + w + 10, y + 9.5], [56 + w, y + 19], [56, y + 19]], color);
      sheet.pdf.text(64, y + 14, name, { size: 11, bold: true, color: i > 2 && i < 7 ? "#1b2430" : "#ffffff" });
    });
    const y = sheet.y + 3 * 23;
    sheet.pdf.shape([[362, y + 9.5], [386, y - 14], [PAGE.width - 56, y - 14], [PAGE.width - 56, y + 33], [386, y + 33]], "#1b2430");
    sheet.pdf.text(462, y + 21, "B", { size: 32, bold: true, color: "#ffffff", align: "center" });
    sheet.y += 9 * 23 + 18;
    sheet.facts([[L("Energy use per year", "Energieverbruik per jaar"), "176 kWh/m²"], [L("Valid until", "Geldig tot en met"), d?.expires ? date(d.expires) : "–"], [L("Survey", "Opname"), date(d ? day(d.at) : new Date().toISOString())], [L("Heating", "Verwarming"), L("Combi boiler", "Combiketel")]]);
    sheet.table([L("Part of the home", "Onderdeel"), L("Now", "Nu"), L("Could be", "Kan beter")], [
      [L("Windows", "Ramen"), L("Double glazing (HR++)", "Dubbel glas (HR++)"), L("Good", "Goed")], [L("Walls", "Muren"), L("Not insulated", "Niet geïsoleerd"), L("Insulate inside", "Binnenkant isoleren")],
      [L("Roof and floor", "Dak en vloer"), L("Neighbours above and below", "Buren boven en onder"), "–"], [L("Ventilation", "Ventilatie"), L("Vents and a fan", "Roosters en ventilator"), L("Humidity control", "Sturing op vocht")],
    ], [2, 2, 2], [], true);
    return save(sheet, kit);
  },

  "house-rules"(kit) {
    const { state, L } = kit;
    const s = state.settings;
    const sheet = new Sheet(L("House rules", "Huisregels"), kit.lang, officeOf(state));
    sheet.title(L("House rules", "Huisregels"), L("For everyone who lives at Lindengracht 42 to 44", "Voor iedereen die woont op Lindengracht 42 tot en met 44"));
    const part = (h: string, items: string[]) => { sheet.h(h); sheet.list(items); };
    part(L("Quiet", "Rust"), [L("Quiet between 22:00 and 7:00. At weekends until 9:00.", "Rust tussen 22.00 en 7.00 uur. In het weekend tot 9.00 uur."), L("Drilling: Monday to Saturday, 9:00 to 18:00.", "Boren: maandag tot en met zaterdag, 9.00 tot 18.00 uur."), L("A party? Tell your neighbours a few days before.", "Een feestje? Laat het je buren een paar dagen eerder weten.")]);
    part(L("Stairs and entrance", "Trap en entree"), [L("Keep the stairs free. It is the way out in a fire.", "Houd de trap vrij. Het is de vluchtweg bij brand."), L("Bicycles go in the storage room, not in the hallway.", "Fietsen staan in de berging, niet in de gang."), L("Close the front door behind you, and don't let strangers in.", "Trek de voordeur achter je dicht en laat geen onbekenden binnen.")]);
    part(L("Waste", "Afval"), [L("General waste: the container on the corner, all week.", "Restafval: de container op de hoek, de hele week."), L("Paper and glass: at the square.", "Papier en glas: bij het plein."), L("Furniture: call the city to have it collected. Never leave it outside.", "Grofvuil: bel de gemeente om het op te laten halen. Zet het nooit zomaar buiten.")]);
    part(L("Safety", "Veiligheid"), [L("Test your smoke alarm every month. Tell us when it doesn't beep.", "Test je rookmelder elke maand. Laat het ons weten als hij niet piept."), L("No barbecue on the balcony.", "Geen barbecue op het balkon."), L("Smell gas? Open a window, go outside and call from there.", "Ruik je gas? Open een raam, ga naar buiten en bel daar.")]);
    sheet.gap(8);
    sheet.note(L(`Something broken? Report it in the app, day or night. In an emergency call ${s.emergencyPhone ?? s.phone}.`, `Is er iets kapot? Meld het in de app, dag en nacht. Bel bij nood ${s.emergencyPhone ?? s.phone}.`));
    return save(sheet, kit);
  },

  "insurance"(kit) {
    const { state, L, date, money } = kit;
    const d = state.documents.find((x) => x.id === "D-6");
    const from = d?.at ?? new Date().toISOString();
    const sheet = new Sheet(L("Building insurance", "Opstalverzekering"), kit.lang, { name: "Polderzeker", tagline: L("Insurance for buildings", "Verzekeringen voor gebouwen"), lines: ["Postbus 100, Waterstad", "polis@polderzeker.example", "020 555 0177"], color: "#5a2f86" });
    sheet.p(`${state.settings.orgName}\n${state.settings.address}`);
    sheet.gap(16);
    sheet.title(L("Policy DEMO-7734120", "Polis DEMO-7734120"), L("Building insurance for rented homes", "Opstalverzekering voor huurwoningen"));
    sheet.facts([[L("Starts on", "Ingangsdatum"), date(from)], [L("Ends on", "Einddatum"), d?.expires ? date(d.expires) : "–"], [L("Rebuilding value", "Herbouwwaarde"), money(214_000_000)], [L("Premium per year", "Premie per jaar"), money(286_450)]]);
    sheet.table([L("Address", "Adres"), L("Own risk", "Eigen risico")], state.homes.map((h) => [place(h), money(50_000)]), [4, 1]);
    sheet.h(L("Covered", "Verzekerd"));
    sheet.list([L("Fire, lightning and explosion", "Brand, blikseminslag en ontploffing"), L("Storm, and rain that comes in through the roof", "Storm, en regen die door het dak naar binnen komt"), L("Leaking pipes, and finding the leak", "Lekkende leidingen, en het opsporen van het lek"), L("Break-in: repair of doors, windows and locks", "Inbraak: herstel van deuren, ramen en sloten")]);
    sheet.h(L("Not covered", "Niet verzekerd"));
    sheet.list([L("Belongings of renters. They need their own contents insurance.", "Spullen van huurders. Zij hebben een eigen inboedelverzekering nodig."), L("Damage by overdue maintenance, rising damp or flooding", "Schade door achterstallig onderhoud, optrekkend vocht of overstroming")]);
    sheet.note(L("Damage? Report it within three working days, with photos and the quote for the repair.", "Schade? Meld het binnen drie werkdagen, met foto's en de offerte voor het herstel."));
    return save(sheet, kit);
  },

  "boiler-guide"(kit) {
    const { state, L } = kit;
    const sheet = new Sheet(L("Your boiler: a short guide", "Je ketel: korte uitleg"), kit.lang, officeOf(state));
    sheet.title(L("Your boiler: a short guide", "Je ketel: korte uitleg"), L("You find it in the kitchen cupboard", "Je vindt hem in de keukenkast"));
    sheet.h(L("Check the pressure", "Controleer de druk"));
    sheet.p(L("The meter should be between 1.5 and 2.0 bar. Below 1.0 the heating may stop. Topping up is fine to do yourself:", "De meter hoort tussen 1,5 en 2,0 bar te staan. Onder 1,0 kan de verwarming stoppen. Bijvullen mag je zelf doen:"));
    sheet.gap(4);
    sheet.list([L("Turn the thermostat down and wait ten minutes", "Zet de thermostaat laag en wacht tien minuten"), L("Connect the hose to the tap, and fill it with water first", "Sluit de slang aan op de kraan en laat hem eerst vollopen"), L("Open the filling valve slowly, until the meter says 1.8", "Open de vulkraan langzaam, tot de meter 1,8 aangeeft"), L("Close the valve, then the tap, and take the hose off", "Sluit de vulkraan, dan de kraan, en haal de slang los")]);
    sheet.h(L("Codes on the display", "Codes op het scherm"));
    sheet.table([L("Code", "Code"), L("What to do", "Wat je doet")], [[L("E01: no flame", "E01: geen vlam"), L("Press reset once. Again? Report it.", "Druk één keer op reset. Weer? Meld het.")], [L("E04: pressure too low", "E04: druk te laag"), L("Top up, as above", "Bijvullen, zoals hierboven")], [L("E09: no water flow", "E09: geen doorstroming"), L("Report it, someone has to come", "Meld het, er moet iemand komen")]], [2, 3], [], true);
    sheet.note(L(`Do you smell gas, or does your carbon monoxide alarm go off? Go outside first. Then call ${state.settings.emergencyPhone ?? state.settings.phone}.`, `Ruik je gas of gaat je koolmonoxidemelder af? Ga eerst naar buiten. Bel dan ${state.settings.emergencyPhone ?? state.settings.phone}.`));
    return save(sheet, kit);
  },

  "service-letter"(kit) {
    const { state, lang, L, money, date } = kit;
    const d = state.documents.find((x) => x.id === "D-8");
    const renter = state.residents.find((r) => r.id === "r4");
    const home = homeOf(state, "h4");
    const [before, after] = [6400, 8650];
    const year = Number((d?.at ?? new Date().toISOString()).slice(0, 4)) - 1;
    const sheet = new Sheet(L("Service costs", "Servicekosten"), lang, officeOf(state));
    sheet.p(`${renter?.name ?? ""}\n${addressOf(home)}\n${home.postalCode} ${home.city}`);
    sheet.gap(16);
    sheet.p(date(d?.at ?? new Date().toISOString()));
    sheet.gap(10);
    sheet.title(L("Your service costs change", "Je servicekosten veranderen"));
    sheet.p(L(`Dear ${renter?.name ?? ""},\n\nEvery month you pay an advance for the service costs. Last year the real costs for your home were higher than the advance. That is why it goes from ${money(before)} to ${money(after)} per month, from ${formatMonth((d?.at ?? "2026-01").slice(0, 7), lang)}.`, `Beste ${renter?.name ?? ""},\n\nJe betaalt elke maand een voorschot voor de servicekosten. Vorig jaar waren de echte kosten voor jouw woning hoger dan het voorschot. Daarom gaat het van ${money(before)} naar ${money(after)} per maand, vanaf ${formatMonth((d?.at ?? "2026-01").slice(0, 7), lang)}.`));
    sheet.gap(10);
    // Twelve times the new advance, so the letter adds up.
    const costs: [string, number, number][] = [[L("Cleaning of stairs and entrance", "Schoonmaak trap en entree"), 24000, 34800], [L("Electricity for stairs and lift", "Stroom voor trap en lift"), 19800, 31200], [L("Lift maintenance", "Onderhoud lift"), 21000, 24600], [L("Caretaker", "Huismeester"), 12000, 13200]];
    const sum = (i: 1 | 2) => costs.reduce((s, c) => s + c[i], 0);
    sheet.table([L("Per year, for your home", "Per jaar, voor jouw woning"), String(year - 1), String(year)], costs.map(([n, a, b]) => [n, money(a), money(b)]), [3, 1, 1], [[L(`Total ${year}`, `Totaal ${year}`), money(sum(2))]]);
    sheet.p(L("You always pay what it really cost. Once a year we add everything up: you get back what you paid too much, or pay the difference.", "Je betaalt altijd wat het echt heeft gekost. Eén keer per jaar tellen we alles op: je krijgt terug wat je te veel betaalde, of betaalt het verschil."));
    sheet.gap(8);
    sheet.p(L(`Do you want to see the invoices behind these amounts? Ask us in the app, or call ${state.settings.phone}.`, `Wil je de facturen achter deze bedragen zien? Vraag ernaar in de app, of bel ${state.settings.phone}.`));
    sheet.gap(14);
    sheet.p(`${L("Kind regards,", "Met vriendelijke groet,")}\n${state.settings.orgName}`);
    return save(sheet, kit);
  },
};

/** The file behind a sample reference, in the language of the reader. */
export async function sampleFile(file: Pick<FileRef, "id" | "mime">, state: State, lang: Lang): Promise<Blob | null> {
  const name = PICTURE.exec(file.id)?.[1];
  if (!name) return null;
  if (file.mime.startsWith("image/")) return get(`${name}.jpg`).catch(() => null);
  const zone = state.settings.timeZone;
  const kit: Kit = { state, lang, L: (en, nl) => (lang === "nl" ? nl : en), money: (c) => formatMoney(c, lang), date: (d) => formatDate(d, lang), day: (d) => dayOf(d, zone) };
  const sent = state.bills.find((b) => `bill-${b.id}` === name && WORK[b.id]);
  const bytes = sent ? bill(kit, sent) : Object.hasOwn(PAPERS, name) ? await PAPERS[name](kit) : null;
  return bytes && new Blob([bytes], { type: "application/pdf" });
}
