// The names «Tilpass» shows for the setup's keys, grouped by where they show in the app. Tests hold them complete.

export const MODULE_NAMES = { hurtigtaster: 'Hurtigtaster', oppslag: 'Oppslag', kort: 'Kort', steg: 'Steg' }

export const OPTION_NAMES = {
  'søk': 'Søkefelt', tasteoppslag: 'Slå opp hurtigtaster', emneknagger: 'Emneknagger', flytt: 'Flytt med dra og slipp',
}

export const COLOR_GROUPS = [
  ['Appen', {
    bakgrunn: 'Bakgrunn', tekst: 'Tekst', flate: 'Lister og felt', dempet: 'Dempet tekst', linje: 'Linjer', lenke: 'Lenker',
    aksent: 'Knapper', 'på aksent': 'Tekst på knapper',
  }],
  ['Kort', { forside: 'Forside', 'på forside': 'Tekst på forsiden', bakside: 'Bakside', 'på bakside': 'Tekst på baksiden', 'lenke på bakside': 'Lenker på baksiden' }],
]

export const ICON_GROUPS = [
  ['Appen', { logo: 'Logo', app: 'Vinduet (Windows)', menylinje: 'Menylinjen (Mac) og oppgavelinjen (Windows)' }],
  ['Knapper', {
    meny: 'Flere valg', undermeny: 'Undermeny', 'søk': 'Søk', 'tøm': 'Tøm søk', tasteoppslag: 'Slå opp hurtigtast', fjern: 'Fjern',
    tilbake: 'Tilbake', snu: 'Snu kortet', 'lås': 'Flytt innhold, låst', 'lås opp': 'Flytt innhold, låst opp',
  }],
]

/** Menu items with a text of their own, renamed on «Meny». */
export const MENU_TEXTS = ['innhold', 'oppsett', 'brukerveiledning', 'avslutt']

/** Every other text but `navn`, which stands on «Utseende». */
export const TEXT_GROUPS = [
  ['Søk', {
    'søk': 'Søkefeltet', 'tøm søk': 'Krysset i søkefeltet', 'slå opp': 'Tastaturknappen', 'trykk hurtigtasten': 'Når appen venter på en hurtigtast',
    treff: 'Antall treff', 'ingen treff': 'Ingen treff', 'ikke i lista': 'Hurtigtast uten treff', 'vis alt': 'Tilbake til hele lista',
    'åpner': 'Hurtigåpneren i tasteoppslaget',
  }],
  ['Innhold', { tom: 'Tom fane', merket: 'Antall valgte emner', 'fjern merke': 'Fjerne et valgt emne', 'også': 'Foran andre navn', engelsk: 'Foran engelsk navn' }],
  ['Lenker og veiledninger', { tilbake: 'Ut av en veiledning', 'tilbake til': 'Tilbake etter en lenke', 'bli her': 'Krysset ved tilbakeknappen' }],
  ['Flytting', { flytt: 'Knappen som låser opp', grep: 'Grepet', 'ikke flyttet': 'Når flyttingen stopper' }],
  ['Undermenyen', { rediger: 'Endre innhold', 'åpne mappe': 'Datamappen', importer: 'Import', eksporter: 'Eksport' }],
  ['Import', { 'importspørsmål': 'Spørsmålet', 'slå sammen': 'Knappen som slår sammen', erstatt: 'Knappen som erstatter', 'passer ikke': 'Feil type fil' }],
  ['Lagring', { lagre: 'Knappen som lagrer', avbryt: 'Knappen som avbryter', forkast: 'Knappen som forkaster', 'endret utenfor': 'Når fila er endret utenfor appen' }],
  ['Vinduet og ikonet', {
    moduler: 'Fanelinjen, for skjermleser', 'flere valg': 'Menyknappen', 'åpne': 'Åpne fra ikonet',
    opptatt: 'Når hurtigåpneren er opptatt', 'kan ikke bruke': 'Når hurtigåpneren ikke virker',
  }],
]
