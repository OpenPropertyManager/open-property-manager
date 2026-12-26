/** Files on repairs, PDF files, and the sample files. Order: English, Dutch. */
export const files = {
  "file.title": ["Files", "Bestanden"], "file.none": ["No files yet. Add a quote, a report or a photo of the result.", "Nog geen bestanden. Voeg een offerte, rapport of foto van het resultaat toe."],
  "file.add": ["Add a file", "Bestand toevoegen"], "file.addText": ["PDF, JPG, PNG or WebP, up to 4 MB.", "Pdf, jpg, png of webp, tot 4 MB."], "file.name": ["Name", "Naam"], "file.added": ["File added", "Bestand toegevoegd"],
  "file.seenTenant": ["The renter can open it", "De huurder kan het openen"], "file.seenContractor": ["The contractor can open it", "De vakman kan het openen"],
  "file.whoTenant": ["Your manager and whoever comes to repair it can open this.", "Je beheerder en degene die het komt maken kunnen dit openen."], "file.whoContractor": ["Only the office can open this, until they share it.", "Alleen het kantoor kan dit openen, tot zij het delen."],
  "file.removeTitle": ["Remove this file?", "Dit bestand verwijderen?"], "file.removeText": ["{name} disappears for everyone. You can't undo this.", "{name} verdwijnt voor iedereen. Je kunt dit niet terugdraaien."],
  "file.remove": ["Remove file: {name}", "Bestand verwijderen: {name}"], "file.open": ["Open {name}", "{name} openen"], "file.download": ["Download", "Downloaden"], "file.newTab": ["Open in a new tab", "Openen in nieuw tabblad"],
  "file.page": ["Page {n} of {total}", "Pagina {n} van {total}"], "file.loading": ["Loading the file…", "Bestand laden…"], "file.noPreview": ["This file can't be shown here. Download it to read it.", "Dit bestand kan hier niet worden getoond. Download het om het te lezen."],
  "file.more": ["Show all {n} pages", "Alle {n} pagina’s tonen"], "file.bill": ["Your invoice (PDF or photo)", "Je factuur (pdf of foto)"], "file.billOpen": ["Open invoice {id}", "Factuur {id} openen"], "file.billKeep": ["Leave empty to keep the file you sent.", "Laat leeg om het bestand te houden dat je stuurde."],
  "error.tooManyFiles": ["A repair can have at most 12 files", "Een reparatie kan maximaal 12 bestanden hebben"],

  "pdf.download": ["Download PDF", "Pdf downloaden"], "pdf.page": ["Page", "Pagina"], "pdf.for": ["For", "Voor"], "pdf.what": ["Description", "Omschrijving"], "pdf.amount": ["Amount", "Bedrag"],

  "seed.ceiling": ["There is a brown stain on the bathroom ceiling, and it is getting bigger", "Er zit een bruine vlek op het plafond van de badkamer en hij wordt groter"], "seed.ceilingTitle": ["Damp stain on the ceiling", "Vochtplek op het plafond"],
  "seed.ceilingAsk": ["Thanks for the photo. Does it drip, or is it only damp?", "Bedankt voor de foto. Druppelt het, of is het alleen vochtig?"], "seed.ceilingSay": ["Only damp. It gets darker when the upstairs neighbours shower.", "Alleen vochtig. Het wordt donkerder als de bovenburen douchen."],
  "seed.ceilingOffice": ["Waterstad Installations found a leaking joint above your ceiling. We approved the quote. They open, dry and close the ceiling on one day.", "Waterstad Installations heeft een lekkende koppeling boven je plafond gevonden. We hebben de offerte goedgekeurd. Ze openen, drogen en sluiten het plafond op één dag."],
  "seed.ceilingDone": ["New joint, ceiling dried and closed, extra vent fitted", "Nieuwe koppeling, plafond gedroogd en dicht, extra ventiel geplaatst"],
  "seed.fan": ["The bathroom fan rattles and hardly takes away any steam", "De afzuiging in de badkamer rammelt en voert bijna geen stoom af"], "seed.fanTitle": ["Bathroom fan is noisy", "Afzuiging badkamer maakt herrie"], "seed.fanDone": ["Fan cleaned, new bearing, runs quietly", "Ventilator schoongemaakt, nieuw lager, loopt stil"],
  "seed.lockMore": ["The latch hits the metal plate, see the photo. I put a chair behind the door last night.", "De schoot raakt de metalen plaat, zie de foto. Ik heb vannacht een stoel achter de deur gezet."],
  "seed.powerMore": ["Number 5 is down. When I push it up, it drops straight away.", "Nummer 5 staat uit. Als ik hem omhoog duw, valt hij meteen weer uit."],
  "seed.heatingMore": ["The display shows E09 and a red light", "Op het schermpje staat E09 en er brandt een rood lampje"],
  "seed.leakMore": ["This is the tap", "Dit is de kraan"],

  "smp.quote": ["Quote: open and repair the ceiling", "Offerte: plafond openen en herstellen"], "smp.after": ["Photo: the ceiling after the repair", "Foto: het plafond na de reparatie"], "smp.report": ["Service report: boiler", "Servicerapport: ketel"], "smp.fuses": ["Fuse box: which group is what", "Meterkast: welke groep is wat"],
  "smp.energy": ["Energy label", "Energielabel"], "smp.rules": ["House rules", "Huisregels"], "smp.policy": ["Building insurance policy", "Polis opstalverzekering"], "smp.boiler": ["Your boiler: a short guide", "Je ketel: korte uitleg"], "smp.service": ["Why your service costs change", "Waarom je servicekosten veranderen"],
} satisfies Record<string, [string, string]>;
