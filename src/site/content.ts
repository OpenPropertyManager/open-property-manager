import type { Lang } from "@/core/types";

/** Texts of the public website. Every claim here must be true for the current version. */
type Item = { t: string; p: string };
type Copy = {
  title: string; description: string; skip: string;
  nav: { features: string; compare: string; install: string; contribute: string; demo: string; menu: string; lang: string };
  hero: { h: string; p: string; demo: string; code: string; note: string };
  facts: string[];
  portals: { h: string; p: string; items: [Item, Item, Item, Item] };
  steps: { h: string; p: string; items: Item[] };
  show: { h: string; assign: Item; safety: Item; bank: Item; statement: Item; sign: Item; inspect: Item };
  more: { h: string; items: Item[] };
  compare: { h: string; p: string; feature: string; rows: string[]; yes: string; no: string; unknown: string; note: string; cells: Record<string, string>; sources: string };
  free: { h: string; p: string; items: Item[] };
  /** Only shown when NEXT_PUBLIC_HELP_URL is set. */
  work: { nav: string; h: string; p: string; items: Item[]; go: string };
  install: { h: string; p: string; try: string; own: string; docs: string; secrets: string };
  status: { h: string; p: string; works: string; notYet: string; worksItems: string[]; notYetItems: string[]; roadmap: string };
  help: { h: string; p: string; items: Item[]; start: string; issues: string };
  end: { h: string; p: string };
  foot: { line: string; project: string; docs: string; licence: string; security: string; fiction: string };
  alt: { overview: string; phone: string; assign: string; safety: string; bank: string; statement: string; sign: string; inspect: string };
};

const en: Copy = {
  title: "Open Property Manager: free, open-source property management",
  description: "Repairs, rent, contractors and owner statements in one place, with an AI agent that helps renters. Free, open source and yours to run.",
  skip: "Skip to content",
  nav: { features: "Features", compare: "Compare", install: "Install", contribute: "Contribute", demo: "Open the demo", menu: "Main menu", lang: "Language" },
  hero: {
    h: "Run your rentals. Own your software.",
    p: "Repairs, rent, contractors and owner statements in one place, with an AI agent that helps your renters day and night. Free, open source and yours to change.",
    demo: "Open the demo", code: "View on GitHub", note: "No account needed. The demo runs in your browser with made-up data.",
  },
  facts: ["MIT licence", "Any PostgreSQL database", "English, Dutch and Turkish", "Works without an AI provider"],
  portals: {
    h: "Four people, one set of records", p: "Everyone gets their own view of the same homes and sees only what concerns them.",
    items: [
      { t: "Renters", p: "Report a problem in a chat, point to the room on the floor plan, and see what each invoice is for." },
      { t: "Managers", p: "Start the day with what needs a decision. Approve repairs, send rent invoices and answer questions." },
      { t: "Contractors", p: "Accept a job, choose a time, finish the work and send the bill, all from a phone." },
      { t: "Owners", p: "See which homes are let, what came in and what was spent, with a statement every month." },
    ],
  },
  steps: {
    h: "A leaking tap, from message to statement", p: "The agent does the asking. People make the decisions.",
    items: [
      { t: "The renter describes it", p: "The agent asks which room and how bad it is. A repair is only sent when the renter agrees." },
      { t: "Danger is checked first", p: "Gas, fire, carbon monoxide, electricity and flooding follow fixed rules, not a language model." },
      { t: "You approve", p: "Suitable contractors are ranked, and every point of the score is visible. You choose." },
      { t: "The contractor picks a time", p: "The renter hears it right away, also when the visit moves or is cancelled." },
      { t: "The renter confirms", p: "Not solved? Then it opens again. Solved? The rating counts for the next job." },
      { t: "The cost lands in the right place", p: "The bill is checked against the job. Once you approve it, it goes on the owner's monthly statement." },
    ],
  },
  show: {
    h: "Look closer",
    assign: { t: "A suggestion you can check", p: "Distance, planned visits, availability, track record and price each give points. If an address is not on the map, distance doesn't count." },
    safety: { t: "Safety that never waits for AI", p: "At a smell of gas the renter gets fixed steps at once, and the report goes to the top of the manager's list." },
    bank: { t: "Your bank file, matched", p: "Import a CSV or CAMT.053 file. Clear matches are ready, doubtful ones wait for you, and importing a file twice changes nothing." },
    statement: { t: "Statements that add up", p: "Rent received, repairs, your fee and what the owner gets. Once published, a statement no longer changes." },
    sign: { t: "Leases, written and signed", p: "Start from a template with the names and amounts filled in. The renter reads it and signs on a phone. The templates are examples: have them checked first." },
    inspect: { t: "Move-in and move-out, side by side", p: "Walk through the home with your phone: condition, note and photos per room. At move-out you see what got worse." },
  },
  more: {
    h: "Also included",
    items: [
      { t: "Leases", p: "Start, end, service costs, deposit and more than one renter. Part of a month is charged per day." },
      { t: "Rent increases", p: "Announce a percentage from a month you choose. Renters get a message." },
      { t: "Rent in one go", p: "All invoices of the month at once, and never the same month twice." },
      { t: "Reminders and late fees", p: "Remind everyone who is late. A fee is always your own choice, and an open question pauses both." },
      { t: "Import from a spreadsheet", p: "Renters, homes and leases, with a check before anything is saved." },
      { t: "Homes and equipment", p: "Rooms, floor plans, where the valve is, and every past repair." },
      { t: "Tasks", p: "Boiler checks and deadlines, once or repeating." },
      { t: "Knowledge base", p: "Answers the agent gives your renters. You write them." },
      { t: "Email", p: "Messages through your own mail server, in the renter's language." },
      { t: "Paying online", p: "Connect your own Mollie account. Renters pay with iDEAL, card and more, and the invoice is marked as paid." },
      { t: "Yearly service costs", p: "Fill in the real costs. The app splits them over homes and days, and shows who pays extra or gets money back." },
      { t: "Export for your accountant", p: "Invoices, payments, bills and refunds of any period in one CSV file." },
    ],
  },
  compare: {
    h: "How it compares", p: "Every product here is good at something. This is what each one says about itself, so you can choose well, even if that is not us.",
    feature: "Feature",
    rows: ["Licence", "Price", "Rent invoices and payments", "Bank statement matching", "Repairs", "Portal for renters", "Portal and statements for owners", "Portal for contractors", "AI for renters", "Rent increases", "Lease and letter templates", "Direct bank link"],
    yes: "Yes", no: "No", unknown: "Not mentioned", note: "Checked on 25 December 2026 against the public pages below. Something missing or changed? Tell us, and we'll correct it.", sources: "Sources",
    cells: { free: "Free", sul: "Source available (SUL 2.0)", commercial: "Commercial", freeSmall: "Free up to 5 homes, private use", from: "From €29.99 a month", file: "Yes, from a file", addon: "Yes, paid add-on", vendors: "List of vendors", app: "Separate app", planned: "Not yet", beta: "Beta" },
  },
  free: {
    h: "Free means free", p: "There is no paid version, no limit on homes and no company that holds your data. You only pay for what you choose to run.",
    items: [
      { t: "The software", p: "€0. Copy it, change it, sell a service with it. Keep the copyright notice, that's all." },
      { t: "A place to run it", p: "Your own server, or a cloud provider such as Supabase, AWS, Azure or Google Cloud." },
      { t: "AI, if you want it", p: "You pay your AI provider directly and set a limit. Without AI, a scripted agent asks fixed questions." },
    ],
  },
  work: {
    nav: "For property managers", h: "Want this for your homes?", p: "You can do everything yourself, for free. If you would rather have someone next to you, we can set it up together.",
    items: [
      { t: "See how it would work", p: "A presentation of ten minutes: what it does, what it costs and what is not finished yet. We ask for your email address to send you the link." },
      { t: "Try it with a few homes", p: "We start small, next to the way you work now, and agree beforehand what has to get better." },
      { t: "Go on, or stop", p: "The code, the database and your data stay yours. You pay for our help, never for the software." },
    ],
    go: "See the presentation",
  },
  install: { h: "Try it, then run it", p: "Look around on your own computer, or start an installation with accounts and a database.", try: "Try it with Node.js", own: "Run it for real with Docker", docs: "Read the installation guide", secrets: "Choose two secrets first. The guide shows where." },
  status: {
    h: "Where it stands", p: "This is a young project and we would rather say so. No organisation has used it for real homes yet.",
    works: "Works today", notYet: "Not there yet",
    worksItems: ["Everything on this page, in the demo and with accounts", "Automatic tests for the rules, the database and the screens", "Automatic accessibility checks, and a layout made for phones"],
    notYetItems: ["A direct bank link: you import a file from your bank", "Tools for privacy requests, such as export and deletion per renter", "Resetting a password by email", "Emergency numbers outside the Netherlands"],
    roadmap: "See the roadmap",
  },
  help: {
    h: "Build it with us", p: "You don't have to write code to make this better.",
    items: [
      { t: "Know the rules in your country?", p: "Tell us how rent, deposits and notice periods work there." },
      { t: "Have a bank file?", p: "Report the column names if your bank's format is not read well. Never send real payments." },
      { t: "Speak another language?", p: "Correct a translation, or help us add yours." },
      { t: "Write TypeScript?", p: "The rules are plain functions with tests, so you can start small." },
    ],
    start: "How to contribute", issues: "Questions and ideas",
  },
  end: { h: "See it for yourself", p: "Report a leak as the renter, then follow it as the manager, the contractor and the owner." },
  foot: { line: "Free and open-source property management.", project: "Project", docs: "Documentation", licence: "MIT licence", security: "Report a security problem", fiction: "People, homes and amounts in the pictures are made up." },
  alt: { overview: "Overview for a manager: rent received, homes let and what needs attention", phone: "A renter's chat with the agent on a phone", assign: "Contractors compared for a leak, with a map and a score for each", safety: "Fixed gas safety steps in the renter's chat", bank: "Bank payments, each with the invoice it pays", statement: "A monthly statement for an owner", sign: "An addition to a lease with a box to sign it", inspect: "A move-out inspection, with a room that is worse than at move-in" },
};

const nl: Copy = {
  title: "Open Property Manager: gratis open source vastgoedbeheer",
  description: "Reparaties, huur, vakmensen en afrekeningen voor eigenaren op één plek, met een AI-agent die huurders helpt. Gratis, open source en van jou.",
  skip: "Naar de inhoud",
  nav: { features: "Functies", compare: "Vergelijken", install: "Installeren", contribute: "Meedoen", demo: "Open de demo", menu: "Hoofdmenu", lang: "Taal" },
  hero: {
    h: "Jouw woningen. Jouw software.",
    p: "Reparaties, huur, vakmensen en afrekeningen op één plek, met een AI-agent die je huurders dag en nacht helpt. Gratis, open source en vrij aan te passen.",
    demo: "Open de demo", code: "Bekijk op GitHub", note: "Je hebt geen account nodig. De demo draait in je browser met verzonnen gegevens.",
  },
  facts: ["MIT-licentie", "Elke PostgreSQL-database", "Nederlands, Engels en Turks", "Werkt ook zonder AI-aanbieder"],
  portals: {
    h: "Vier mensen, één administratie", p: "Iedereen kijkt op een eigen manier naar dezelfde woningen, en ziet alleen wat voor hen bedoeld is.",
    items: [
      { t: "Huurders", p: "Melden een probleem in een chat, wijzen de ruimte aan op de plattegrond en zien waar elke factuur voor is." },
      { t: "Beheerders", p: "Beginnen de dag met wat een besluit nodig heeft. Keuren reparaties goed, versturen huurfacturen en beantwoorden vragen." },
      { t: "Vakmensen", p: "Nemen een klus aan, kiezen een tijd, ronden het werk af en sturen de factuur, gewoon vanaf hun telefoon." },
      { t: "Eigenaren", p: "Zien welke woningen verhuurd zijn, wat er binnenkwam en wat er is uitgegeven, met elke maand een afrekening." },
    ],
  },
  steps: {
    h: "Een lekkende kraan, van bericht tot afrekening", p: "De agent stelt de vragen. Mensen nemen de besluiten.",
    items: [
      { t: "De huurder vertelt wat er is", p: "De agent vraagt welke ruimte het is en hoe erg. Een reparatie wordt pas verstuurd als de huurder akkoord is." },
      { t: "Eerst kijken of er gevaar is", p: "Gas, brand, koolmonoxide, elektriciteit en overstroming volgen vaste regels, geen taalmodel." },
      { t: "Jij keurt goed", p: "Geschikte vakmensen staan op volgorde en elk punt van de score is zichtbaar. Jij kiest." },
      { t: "De vakman kiest een tijd", p: "De huurder hoort het meteen, ook als het bezoek verschuift of niet doorgaat." },
      { t: "De huurder bevestigt", p: "Niet opgelost? Dan gaat de melding weer open. Wel opgelost? De beoordeling telt mee bij de volgende klus." },
      { t: "De kosten komen goed terecht", p: "De factuur wordt met de klus vergeleken. Keur je hem goed, dan komt hij op de maandafrekening van de eigenaar." },
    ],
  },
  show: {
    h: "Kijk van dichtbij",
    assign: { t: "Een voorstel dat je kunt controleren", p: "Afstand, geplande bezoeken, beschikbaarheid, eerdere resultaten en prijs geven elk punten. Staat een adres niet op de kaart, dan telt afstand niet mee." },
    safety: { t: "Veiligheid wacht nooit op AI", p: "Bij een gaslucht krijgt de huurder meteen vaste stappen, en de melding komt bovenaan de lijst van de beheerder." },
    bank: { t: "Je bankbestand, al gekoppeld", p: "Importeer een CSV- of CAMT.053-bestand. Duidelijke betalingen staan klaar, twijfelgevallen wachten op jou, en een bestand twee keer importeren verandert niets." },
    statement: { t: "Afrekeningen die kloppen", p: "Ontvangen huur, reparaties, jouw vergoeding en wat de eigenaar krijgt. Na publicatie verandert een afrekening niet meer." },
    sign: { t: "Contracten maken en laten tekenen", p: "Begin met een sjabloon waarin namen en bedragen al zijn ingevuld. De huurder leest en tekent op de telefoon. De sjablonen zijn voorbeelden: laat ze eerst controleren." },
    inspect: { t: "Intrek en vertrek naast elkaar", p: "Loop met je telefoon door de woning: staat, notitie en foto's per kamer. Bij vertrek zie je wat er slechter is geworden." },
  },
  more: {
    h: "Zit er ook in",
    items: [
      { t: "Huurcontracten", p: "Begin, einde, servicekosten, borg en meer dan één huurder. Een deel van een maand wordt per dag berekend." },
      { t: "Huurverhoging", p: "Kondig een percentage aan vanaf een maand die jij kiest. Huurders krijgen bericht." },
      { t: "Huur in één keer", p: "Alle facturen van de maand tegelijk, en nooit twee keer dezelfde maand." },
      { t: "Herinneringen en extra kosten", p: "Herinner iedereen die te laat is. Kosten rekenen is altijd je eigen keuze, en een open vraag zet beide stil." },
      { t: "Importeren uit een spreadsheet", p: "Huurders, woningen en contracten, met een controle voordat er iets wordt opgeslagen." },
      { t: "Woningen en apparatuur", p: "Ruimtes, plattegronden, waar de kraan zit, en elke eerdere reparatie." },
      { t: "Taken", p: "Ketelcontroles en deadlines, eenmalig of herhalend." },
      { t: "Kennisbank", p: "De antwoorden die de agent aan je huurders geeft. Jij schrijft ze." },
      { t: "E-mail", p: "Berichten via je eigen mailserver, in de taal van de huurder." },
      { t: "Online betalen", p: "Koppel je eigen Mollie-account. Huurders betalen met iDEAL, kaart en meer, en de factuur komt op betaald." },
      { t: "Servicekosten per jaar", p: "Vul de echte kosten in. De app verdeelt ze over woningen en dagen, en laat zien wie bijbetaalt of geld terugkrijgt." },
      { t: "Export voor je boekhouder", p: "Facturen, betalingen, kosten en terugbetalingen van elke periode in één CSV-bestand." },
    ],
  },
  compare: {
    h: "Vergelijk met andere software", p: "Elk product hier is ergens goed in. Dit is wat ze er zelf over zeggen, zodat je goed kunt kiezen, ook als dat niet voor ons is.",
    feature: "Functie",
    rows: ["Licentie", "Prijs", "Huurfacturen en betalingen", "Bankafschrift koppelen", "Reparaties", "Portaal voor huurders", "Portaal en afrekening voor eigenaren", "Portaal voor vakmensen", "AI voor huurders", "Huurverhoging", "Sjablonen voor contracten en brieven", "Directe bankkoppeling"],
    yes: "Ja", no: "Nee", unknown: "Niet vermeld", note: "Gecontroleerd op 25 december 2026 met de openbare pagina's hieronder. Ontbreekt er iets of is iets veranderd? Laat het weten, dan passen we het aan.", sources: "Bronnen",
    cells: { free: "Gratis", sul: "Broncode in te zien (SUL 2.0)", commercial: "Commercieel", freeSmall: "Gratis tot 5 woningen, privégebruik", from: "Vanaf € 29,99 per maand", file: "Ja, met een bestand", addon: "Ja, betaalde uitbreiding", vendors: "Lijst met leveranciers", app: "Losse app", planned: "Nog niet", beta: "Bèta" },
  },
  free: {
    h: "Gratis is echt gratis", p: "Er is geen betaalde versie, geen limiet op het aantal woningen en geen bedrijf dat je gegevens beheert. Je betaalt alleen voor wat je zelf kiest.",
    items: [
      { t: "De software", p: "€ 0. Kopieer het, pas het aan, verkoop er een dienst mee. Laat alleen de copyrightregel staan." },
      { t: "Een plek om het te draaien", p: "Je eigen server, of een cloudaanbieder zoals Supabase, AWS, Azure of Google Cloud." },
      { t: "AI, als je dat wilt", p: "Je betaalt je AI-aanbieder rechtstreeks en stelt een limiet in. Zonder AI stelt een script vaste vragen." },
    ],
  },
  work: {
    nav: "Voor beheerders", h: "Dit voor jouw woningen?", p: "Je kunt alles zelf doen, gratis. Heb je liever iemand naast je, dan zetten we het samen op.",
    items: [
      { t: "Bekijk hoe het zou werken", p: "Een presentatie van tien minuten: wat het doet, wat het kost en wat nog niet af is. We vragen je e-mailadres om je de link te sturen." },
      { t: "Probeer het met een paar woningen", p: "We beginnen klein, naast de manier waarop je nu werkt, en spreken vooraf af wat er beter moet gaan." },
      { t: "Doorgaan of stoppen", p: "De code, de database en je gegevens blijven van jou. Je betaalt voor onze hulp, nooit voor de software." },
    ],
    go: "Bekijk de presentatie",
  },
  install: { h: "Eerst proberen, dan gebruiken", p: "Kijk rond op je eigen computer, of start een installatie met accounts en een database.", try: "Uitproberen met Node.js", own: "Echt gebruiken met Docker", docs: "Lees de installatiegids (Engels)", secrets: "Kies eerst twee geheime waarden. De gids laat zien waar." },
  status: {
    h: "Hoe ver we zijn", p: "Dit is een jong project, en dat zeggen we liever eerlijk. Nog geen enkele organisatie gebruikt het voor echte woningen.",
    works: "Werkt nu", notYet: "Nog niet",
    worksItems: ["Alles op deze pagina, in de demo en met accounts", "Automatische tests van de regels, de database en de schermen", "Automatische controle op toegankelijkheid, en een indeling voor telefoons"],
    notYetItems: ["Een directe bankkoppeling: je importeert een bestand van je bank", "Hulpmiddelen voor privacyverzoeken, zoals export en verwijdering per huurder", "Een wachtwoord herstellen via e-mail", "Noodnummers buiten Nederland"],
    roadmap: "Bekijk de roadmap",
  },
  help: {
    h: "Bouw mee", p: "Je hoeft niet te kunnen programmeren om dit beter te maken.",
    items: [
      { t: "Ken je de regels in jouw land?", p: "Vertel hoe huur, borg en opzegtermijnen daar werken." },
      { t: "Heb je een bankbestand?", p: "Meld de kolomnamen als het bestand van jouw bank niet goed wordt gelezen. Stuur nooit echte betalingen." },
      { t: "Spreek je nog een taal?", p: "Verbeter een vertaling, of help ons jouw taal toe te voegen." },
      { t: "Schrijf je TypeScript?", p: "De regels zijn gewone functies met tests, dus je kunt klein beginnen." },
    ],
    start: "Zo doe je mee", issues: "Vragen en ideeën",
  },
  end: { h: "Bekijk het zelf", p: "Meld een lekkage als huurder en volg die daarna als beheerder, vakman en eigenaar." },
  foot: { line: "Gratis en open source vastgoedbeheer.", project: "Project", docs: "Documentatie", licence: "MIT-licentie", security: "Beveiligingsprobleem melden", fiction: "De mensen, woningen en bedragen op de afbeeldingen zijn verzonnen." },
  alt: { overview: "Overzicht voor een beheerder: ontvangen huur, verhuurde woningen en wat aandacht vraagt", phone: "De chat van een huurder met de agent op een telefoon", assign: "Vakmensen vergeleken voor een lekkage, met een kaart en een score", safety: "Vaste stappen bij een gaslucht in de chat van de huurder", bank: "Bankbetalingen met de factuur die elke betaling voldoet", statement: "Een maandafrekening voor een eigenaar", sign: "Een aanvulling op een huurcontract met een vak om te tekenen", inspect: "Een inspectie bij vertrek, met een kamer die slechter is dan bij intrek" },
};

const tr: Copy = {
  title: "Open Property Manager: ücretsiz, açık kaynak mülk yönetimi",
  description: "Onarımlar, kira, ustalar ve mülk sahibi hesap özetleri tek yerde; kiracılara yardım eden bir yapay zekâ asistanıyla. Ücretsiz ve açık kaynak.",
  skip: "İçeriğe geç",
  nav: { features: "Özellikler", compare: "Karşılaştır", install: "Kurulum", contribute: "Katkı", demo: "Demoyu aç", menu: "Ana menü", lang: "Dil" },
  hero: {
    h: "Evler sizin. Yazılım da sizin.",
    p: "Onarımlar, kira, ustalar ve hesap özetleri tek yerde; kiracılarınıza gece gündüz yardım eden bir yapay zekâ asistanıyla. Ücretsiz, açık kaynak ve değiştirilebilir.",
    demo: "Demoyu aç", code: "GitHub'da görüntüle", note: "Hesap gerekmez. Demo, kurgusal verilerle tarayıcınızda çalışır.",
  },
  facts: ["MIT lisansı", "Her PostgreSQL veritabanı", "Türkçe, İngilizce ve Felemenkçe", "Yapay zekâ sağlayıcısı olmadan da çalışır"],
  portals: {
    h: "Dört kişi, tek kayıt", p: "Herkes aynı evleri kendi ekranından görür ve yalnızca kendisini ilgilendireni görür.",
    items: [
      { t: "Kiracılar", p: "Sorunu sohbette bildirir, odayı kat planında gösterir ve her faturanın ne için olduğunu görür." },
      { t: "Yöneticiler", p: "Güne karar bekleyen işlerle başlar. Onarımları onaylar, kira faturalarını gönderir, soruları yanıtlar." },
      { t: "Ustalar", p: "İşi kabul eder, saat seçer, işi bitirir ve faturayı gönderir, hepsi telefondan." },
      { t: "Mülk sahipleri", p: "Hangi evlerin kirada olduğunu, ne geldiğini ve ne harcandığını her ay bir özetle görür." },
    ],
  },
  steps: {
    h: "Damlayan musluk: mesajdan hesap özetine", p: "Soruları asistan sorar. Kararı insanlar verir.",
    items: [
      { t: "Kiracı anlatır", p: "Asistan hangi oda olduğunu ve ne kadar ciddi olduğunu sorar. Onarım ancak kiracı onaylayınca gönderilir." },
      { t: "Önce tehlike kontrolü", p: "Gaz, yangın, karbonmonoksit, elektrik ve su baskını dil modeline değil, sabit kurallara uyar." },
      { t: "Siz onaylarsınız", p: "Uygun ustalar sıralanır ve puanın her parçası görünür. Seçim sizindir." },
      { t: "Usta saat seçer", p: "Kiracı hemen öğrenir; ziyaret değişirse veya iptal olursa da." },
      { t: "Kiracı doğrular", p: "Çözülmedi mi? Kayıt yeniden açılır. Çözüldü mü? Puan bir sonraki işte sayılır." },
      { t: "Masraf doğru yere gider", p: "Fatura işle karşılaştırılır. Onaylarsanız mülk sahibinin aylık özetinde yer alır." },
    ],
  },
  show: {
    h: "Yakından bakın",
    assign: { t: "Kontrol edebileceğiniz bir öneri", p: "Mesafe, planlı ziyaretler, müsaitlik, geçmiş sonuçlar ve fiyat puan verir. Adres haritada yoksa mesafe sayılmaz." },
    safety: { t: "Güvenlik yapay zekâyı beklemez", p: "Gaz kokusunda kiracı hemen sabit adımları görür ve bildirim yöneticinin listesinde en üste çıkar." },
    bank: { t: "Banka dosyanız eşleşmiş olarak", p: "CSV veya CAMT.053 dosyası içe aktarın. Net eşleşmeler hazırdır, şüpheliler sizi bekler; aynı dosyayı iki kez aktarmak hiçbir şeyi değiştirmez." },
    statement: { t: "Tutarlı hesap özetleri", p: "Alınan kira, onarımlar, ücretiniz ve mülk sahibine kalan. Yayımlanan özet artık değişmez." },
    sign: { t: "Sözleşmeyi yazın, imzalatın", p: "Adların ve tutarların doldurulduğu bir şablonla başlayın. Kiracı telefonundan okur ve imzalar. Şablonlar örnektir: önce kontrol ettirin." },
    inspect: { t: "Giriş ve çıkış yan yana", p: "Telefonunuzla evi gezin: her oda için durum, not ve fotoğraf. Çıkışta neyin kötüleştiğini görürsünüz." },
  },
  more: {
    h: "Bunlar da dahil",
    items: [
      { t: "Sözleşmeler", p: "Başlangıç, bitiş, aidat, depozito ve birden fazla kiracı. Eksik aylar gün gün hesaplanır." },
      { t: "Kira artışı", p: "Seçtiğiniz aydan itibaren bir yüzde duyurun. Kiracılara bilgi verilir." },
      { t: "Kiralar tek seferde", p: "Ayın bütün faturaları bir arada; aynı ay asla iki kez değil." },
      { t: "Hatırlatma ve gecikme ücreti", p: "Geciken herkese hatırlatın. Ücret eklemek hep sizin kararınızdır; açık bir soru ikisini de durdurur." },
      { t: "Tablodan içe aktarma", p: "Kiracılar, evler ve sözleşmeler; kaydetmeden önce kontrol edilir." },
      { t: "Evler ve cihazlar", p: "Odalar, kat planları, vananın yeri ve geçmiş onarımlar." },
      { t: "Görevler", p: "Kombi kontrolleri ve son tarihler; bir kez veya tekrarlı." },
      { t: "Bilgi bankası", p: "Asistanın kiracılara verdiği yanıtlar. Siz yazarsınız." },
      { t: "E-posta", p: "Kendi posta sunucunuzla, kiracının dilinde mesajlar." },
      { t: "Çevrimiçi ödeme", p: "Kendi Mollie hesabınızı bağlayın. Kiracılar iDEAL, kart ve başka yollarla öder; fatura ödendi olarak işaretlenir." },
      { t: "Yıllık aidat hesabı", p: "Gerçek masrafları girin. Uygulama evlere ve günlere böler, kimin ödeyeceğini veya geri alacağını gösterir." },
      { t: "Muhasebeciniz için dışa aktarma", p: "İstediğiniz dönemin faturaları, ödemeleri, masrafları ve iadeleri tek bir CSV dosyasında." },
    ],
  },
  compare: {
    h: "Karşılaştırma", p: "Buradaki her ürün bir konuda iyidir. Aşağıda kendileri hakkında söyledikleri var; bizi seçmeseniz bile doğru seçin diye.",
    feature: "Özellik",
    rows: ["Lisans", "Fiyat", "Kira faturaları ve ödemeler", "Banka ekstresi eşleştirme", "Onarımlar", "Kiracı portalı", "Mülk sahibi portalı ve özetleri", "Usta portalı", "Kiracılar için yapay zekâ", "Kira artışı", "Sözleşme ve mektup şablonları", "Doğrudan banka bağlantısı"],
    yes: "Var", no: "Yok", unknown: "Belirtilmemiş", note: "25 Aralık 2026'da aşağıdaki herkese açık sayfalardan kontrol edildi. Eksik veya değişen bir şey varsa bize bildirin, düzeltelim.", sources: "Kaynaklar",
    cells: { free: "Ücretsiz", sul: "Kaynak kodu görülebilir (SUL 2.0)", commercial: "Ticari", freeSmall: "5 eve kadar kişisel kullanım ücretsiz", from: "Ayda 29,99 €'dan başlayan", file: "Var, dosyayla", addon: "Var, ücretli eklenti", vendors: "Tedarikçi listesi", app: "Ayrı uygulama", planned: "Henüz yok", beta: "Beta" },
  },
  free: {
    h: "Gerçekten ücretsiz", p: "Ücretli sürüm, ev sınırı veya verilerinizi tutan bir şirket yok. Yalnızca kendi seçtiğiniz hizmetlere ödersiniz.",
    items: [
      { t: "Yazılım", p: "0 €. Kopyalayın, değiştirin, onunla hizmet satın. Yalnızca telif satırını koruyun." },
      { t: "Çalışacağı yer", p: "Kendi sunucunuz veya Supabase, AWS, Azure, Google Cloud gibi bir sağlayıcı." },
      { t: "İsterseniz yapay zekâ", p: "Sağlayıcınıza doğrudan ödersiniz ve bir sınır koyarsınız. Yapay zekâ olmadan sabit bir akış soruları sorar." },
    ],
  },
  work: {
    nav: "Yöneticiler için", h: "Bunu kendi evleriniz için ister misiniz?", p: "Her şeyi kendiniz, ücretsiz yapabilirsiniz. Yanınızda biri olsun isterseniz birlikte kurabiliriz.",
    items: [
      { t: "Nasıl çalışacağını görün", p: "On dakikalık İngilizce sunum: ne yapar, ne kadar tutar ve henüz ne eksik. Bağlantıyı göndermek için e-posta adresinizi isteriz." },
      { t: "Birkaç evle deneyin", p: "Şimdiki çalışma biçiminizin yanında küçük başlarız ve neyin iyileşmesi gerektiğini önceden kararlaştırırız." },
      { t: "Devam edin veya bırakın", p: "Kod, veritabanı ve verileriniz sizin kalır. Yalnızca yardımımız için ödersiniz, yazılım için asla." },
    ],
    go: "Sunumu görün",
  },
  install: { h: "Önce deneyin, sonra kullanın", p: "Kendi bilgisayarınızda deneyin veya hesaplı ve veritabanlı bir kurulum başlatın.", try: "Node.js ile deneyin", own: "Docker ile gerçek kurulum", docs: "Kurulum rehberini okuyun (İngilizce)", secrets: "Önce iki gizli değer seçin. Rehber nereye yazılacağını gösterir." },
  status: {
    h: "Şu anki durum", p: "Bu genç bir proje ve bunu açıkça söylüyoruz. Henüz hiçbir kuruluş gerçek evler için kullanmadı.",
    works: "Bugün çalışanlar", notYet: "Henüz olmayanlar",
    worksItems: ["Bu sayfadaki her şey; demoda ve hesaplarla", "Kurallar, veritabanı ve ekranlar için otomatik testler", "Otomatik erişilebilirlik kontrolleri ve telefona uygun düzen"],
    notYetItems: ["Doğrudan banka bağlantısı: bankanızdan aldığınız dosyayı içe aktarırsınız", "Kiracı başına dışa aktarma ve silme gibi gizlilik araçları", "E-postayla parola sıfırlama", "Hollanda dışındaki acil numaralar"],
    roadmap: "Yol haritasını görün",
  },
  help: {
    h: "Birlikte geliştirelim", p: "Katkı için kod yazmanız gerekmez.",
    items: [
      { t: "Ülkenizin kurallarını biliyor musunuz?", p: "Kira, depozito ve ihbar sürelerinin nasıl işlediğini anlatın." },
      { t: "Banka dosyanız mı var?", p: "Bankanızın dosyası iyi okunmuyorsa sütun adlarını bildirin. Gerçek ödeme göndermeyin." },
      { t: "Başka bir dil mi konuşuyorsunuz?", p: "Bir çeviriyi düzeltin veya kendi dilinizi eklememize yardım edin." },
      { t: "TypeScript mi yazıyorsunuz?", p: "Kurallar testli, sade fonksiyonlardır; küçük başlayabilirsiniz." },
    ],
    start: "Nasıl katkı yapılır", issues: "Sorular ve fikirler",
  },
  end: { h: "Kendiniz görün", p: "Kiracı olarak bir sızıntı bildirin; sonra yönetici, usta ve mülk sahibi olarak izleyin." },
  foot: { line: "Ücretsiz ve açık kaynak mülk yönetimi.", project: "Proje", docs: "Belgeler", licence: "MIT lisansı", security: "Güvenlik sorunu bildirin", fiction: "Görsellerdeki kişiler, evler ve tutarlar kurgusaldır." },
  alt: { overview: "Yönetici için genel bakış: alınan kira, kiradaki evler ve ilgi bekleyenler", phone: "Telefonda kiracının asistanla sohbeti", assign: "Bir sızıntı için harita ve puanla karşılaştırılan ustalar", safety: "Kiracının sohbetinde sabit gaz güvenliği adımları", bank: "Her birinin ödediği faturayla banka ödemeleri", statement: "Mülk sahibi için aylık hesap özeti", sign: "İmza kutusu olan bir sözleşme eki", inspect: "Bir odanın girişten daha kötü olduğu bir çıkış kontrolü" },
};

export const COPY: Record<Lang, Copy> = { en, nl, tr };

/** What each product says about itself. Cells: y yes, n no, ? not mentioned, or a key of `compare.cells`. */
export const PRODUCTS = [
  { name: "Open Property Manager", cells: ["MIT", "free", "y", "file", "y", "y", "y", "y", "y", "y", "y", "planned"] },
  { name: "OpenProperty", cells: ["MIT", "free", "y", "file", "y", "n", "n", "vendors", "?", "?", "?", "n"] },
  { name: "Condo", cells: ["MIT", "free", "y", "?", "y", "app", "?", "?", "app", "?", "?", "?"] },
  { name: "MicroRealEstate", cells: ["sul", "freeSmall", "y", "?", "?", "y", "?", "?", "?", "?", "y", "?"] },
  { name: "Proqerty", cells: ["commercial", "from", "y", "addon", "y", "y", "y", "?", "?", "y", "beta", "addon"] },
] as const;
export const SOURCES = [
  ["OpenProperty", "https://github.com/clawnify/OpenProperty"], ["Condo", "https://github.com/open-condo-software/condo"],
  ["MicroRealEstate", "https://github.com/microrealestate/microrealestate"], ["Proqerty", "https://www.proqerty.com/nl/tarieven"],
] as const;
