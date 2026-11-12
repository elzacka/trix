import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  formatKeys, comboId, lookupId, lookupShortcuts, parseShortcuts, filterShortcuts, parseEntries, lead, alphabetical, searchEntries, inline,
  mergeShortcuts, mergeEntries, sortShortcuts, parseSetup, fill, contrast, contrastProblems, contentName, iconName, ICONS, TEXTS, TOKENS, MODULES,
  formatSetup, setupHeader, moveItem, moveGroup, CELL_LIMIT, slug, linkSegments, linkText, contentLink, linkedTab, findAnchor, linkProblems,
} from '../ui/parse.js'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')

test('keys as symbols on a Mac and words on Windows', () => {
  assert.deepEqual(formatKeys('ctrl shift S', 'windows'), ['Ctrl+Shift+S'])
  assert.deepEqual(formatKeys('ctrl+shift+s', 'mac'), ['⌃⇧S'])
  assert.deepEqual(formatKeys('⌘⇧4', 'mac'), ['⌘⇧4'])
  assert.deepEqual(formatKeys('⌃⌘ mellomrom eller fn E', 'mac'), ['⌃⌘ Mellomrom', '🌐\uFE0EE'])
  assert.deepEqual(formatKeys('🌐F eller 🌐\uFE0E⌃F', 'mac'), ['🌐\uFE0EF', '🌐\uFE0E⌃F'])
  assert.deepEqual(formatKeys('fn F', 'windows'), ['Fn+F'])
  assert.deepEqual(formatKeys('⌘⌥ esc', 'mac'), ['⌘⌥ Esc'])
  assert.deepEqual(formatKeys('win .', 'windows'), ['Win+.'])
  assert.deepEqual(formatKeys('ctrl +', 'windows'), ['Ctrl++'])
  assert.deepEqual(formatKeys('CommandOrControl+Alt+KeyT', 'mac'), ['⌘⌥T'])
  assert.deepEqual(formatKeys('CommandOrControl+Alt+KeyT', 'windows'), ['Ctrl+Alt+T'])
})

test('one or two key columns, in file order', () => {
  const text = [
    '# Tittel', '<!--', '- Skjult | ctrl H', '-->', '## A', '- Kopier | ctrl C | ⌘C',
    '- Bare Windows | win D |', '- Felles | F1', 'Notat', '## Tom', '## B', '* Lim inn | ctrl V',
  ].join('\r\n')
  assert.deepEqual(parseShortcuts(text, 'mac'), [
    { title: 'A', line: 4, items: [
      { title: 'Kopier', line: 5, keys: [[{ keys: '⌘C' }]], combos: ['cmd C'] },
      { title: 'Felles', line: 7, keys: [[{ keys: 'F1' }]], combos: ['F1'] },
    ] },
    { title: 'B', line: 10, items: [{ title: 'Lim inn', line: 11, keys: [[{ keys: '⌃V' }]], combos: ['ctrl V'] }] },
  ])
  assert.equal(parseShortcuts(text, 'windows')[0].items[1].keys[0][0].keys, 'Win+D')
  const pipe = parseShortcuts('- Loddrett strek \\| | | ⌥7\n- Omvendt skråstrek \\ | | ⌥⇧7', 'mac')[0].items
  assert.deepEqual(pipe.map(i => [i.title, i.keys[0][0].keys]), [['Loddrett strek |', '⌥7'], ['Omvendt skråstrek \\', '⌥⇧7']])
  const [held] = parseShortcuts('- Lukk | "Hold inne" ctrl W eller ctrl K «så» ctrl W | ⌘W', 'windows')[0].items
  assert.deepEqual(held.keys, [[{ text: 'Hold inne' }, { keys: 'Ctrl+W' }], [{ keys: 'Ctrl+K' }, { text: 'så' }, { keys: 'Ctrl+W' }]])
  assert.deepEqual(held.combos, ['ctrl W'])
})

test('search matches group, name and keys', () => {
  const sections = parseShortcuts('## Redigering\n- Kopier | ctrl C\n- Lim inn | ctrl V', 'windows')
  assert.equal(filterShortcuts(sections, 'redigering lim')[0].items.length, 1)
  assert.equal(filterShortcuts(sections, 'ctrl+c')[0].items[0].title, 'Kopier')
  assert.deepEqual(filterShortcuts(sections, 'finnes ikke'), [])
})

test('a combination is the same however it is written', () => {
  assert.equal(comboId('⌘⇧4', 'mac'), 'shift cmd 4')
  assert.equal(comboId('shift cmd 4', 'mac'), 'shift cmd 4')
  assert.equal(comboId('Ctrl+Shift+S', 'windows'), comboId('shift ctrl s', 'windows'))
  assert.equal(comboId('mod c', 'mac'), 'cmd C')
  assert.equal(comboId('kopier', 'mac'), null)
})

test('a search reads as a lookup only when it is a combination', () => {
  assert.equal(lookupId('cmd shift 4', 'mac'), 'shift cmd 4')
  assert.equal(lookupId('F11', 'windows'), 'F11')
  assert.equal(lookupId('lim', 'mac'), null)
  assert.equal(lookupId('tab', 'mac'), null)
  assert.equal(lookupId('shift', 'mac'), null)
  assert.equal(lookupId('', 'mac'), null)
  assert.equal(lookupId('ctrl +', 'windows'), 'ctrl +')
})

test('lookup finds every line that uses the combination, alternatives included', () => {
  const sections = parseShortcuts('## A\n- Emoji | win . | ⌃⌘ mellomrom eller fn E\n- Søk | win S | ⌘ mellomrom', 'mac')
  assert.deepEqual(lookupShortcuts(sections, lookupId('fn e', 'mac'))[0].items.map(i => i.title), ['Emoji'])
  assert.equal(comboId('🌐\uFE0EE', 'mac'), comboId('fn E', 'mac'))
  assert.equal(comboId('⌘←', 'mac'), comboId('cmd venstre', 'mac'))
  assert.deepEqual(lookupShortcuts(sections, lookupId('cmd mellomrom', 'mac'))[0].items.map(i => i.title), ['Søk'])
  assert.deepEqual(lookupShortcuts(sections, lookupId('cmd X', 'mac')), [])
})

const sheet = [
  '# Jukselapp', '## KI', '### Benchmark', 'Første linje', 'fortsetter.', '', 'Nytt avsnitt.',
  'Også: Referansetest, evaluation suite', '**Engelsk:** Benchmark', '#ki #Analyse', '## Personvern', '### Anonymisering',
  'Forklaring.', '#personvern', '### Åpne vekter', 'Vekter.', '#ki',
].join('\n')

test('entries with paragraphs, aliases and tags', () => {
  const [ki, personvern] = parseEntries(sheet)
  assert.equal(ki.title, 'KI')
  assert.deepEqual(ki.entries[0], {
    id: 0, title: 'Benchmark', line: 2, blocks: [{ type: 'p', text: 'Første linje fortsetter.' }, { type: 'p', text: 'Nytt avsnitt.' }],
    aliases: ['Referansetest', 'evaluation suite'], english: ['Benchmark'], tags: ['ki', 'analyse'],
  })
  assert.deepEqual(personvern.entries.map(e => e.id), [1, 2])
})

test('entries with subheadings and lists: a card\'s back, a guide\'s steps', () => {
  const text = '## G\n### Kort\nForside\n#### Hva\n- en\n\n- to\nTekst\n1. først\n2) så\n#emne'
  const [card] = parseEntries(text)[0].entries
  assert.equal(lead(card), 'Forside')
  assert.deepEqual(card.blocks, [
    { type: 'p', text: 'Forside' }, { type: 'h', text: 'Hva' }, { type: 'ul', items: ['en', 'to'] },
    { type: 'p', text: 'Tekst' }, { type: 'ol', items: ['først', 'så'] },
  ])
  assert.deepEqual(card.tags, ['emne'])
  assert.equal(lead(parseEntries('### A\n#### Steg\nTekst')[0].entries[0]), '')
  assert.deepEqual(parseEntries('### A\n- en\n  to\n  - tre\n1. fire\n   fem\n\n  Seks')[0].entries[0].blocks, [
    { type: 'ul', items: ['en to', 'tre'] }, { type: 'ol', items: ['fire fem'] }, { type: 'p', text: 'Seks' },
  ])
  assert.deepEqual(searchEntries(parseEntries(text), 'så').map(e => e.title), ['Kort'])
})

test('a ::: box holds the blocks up to ::: or the next line that is not content; not a front or a lead', () => {
  const text = '### A\n::: Mer\nInni\n#### Del\n- en\n:::\n- to\nUte\n::: Igjen [x](#a)\nSist\nOgså: B\n### C\n::: Åpen\nTekst'
  const [a, c] = parseEntries(text)[0].entries
  const box = { title: 'Mer' }
  assert.deepEqual(a.blocks, [
    { type: 'p', text: 'Inni', box }, { type: 'h', text: 'Del', box }, { type: 'ul', items: ['en'], box },
    { type: 'ul', items: ['to'] }, { type: 'p', text: 'Ute' }, { type: 'p', text: 'Sist', box: { title: 'Igjen [x](#a)' } },
  ])
  assert.equal(a.blocks[0].box, a.blocks[2].box)
  assert.deepEqual(a.aliases, ['B'])
  assert.equal(lead(c), '')
  assert.deepEqual(searchEntries(parseEntries(text), 'igjen').map(e => e.title), ['A'])
  assert.deepEqual(findAnchor(text, 'oppslag', 'del'), { entry: a, anchor: 'del' })
})

test('a ::: box in Hurtigtaster folds its lines; search finds its title, A–Å keeps it after the rest', () => {
  const text = '## G\n::: Sjelden\n- Zoom | ⌘+\n:::\n- Kopier | ⌘C\n## H\n::: Mer [x](Borte.md)\n- Lim | ⌘V'
  const [g, h] = parseShortcuts(text, 'mac')
  assert.deepEqual([g.items.map(i => [i.title, i.box?.title]), h.items[0].box], [[['Zoom', 'Sjelden'], ['Kopier', undefined]], { title: 'Mer [x](Borte.md)' }])
  assert.deepEqual(sortShortcuts(parseShortcuts(text, 'mac'))[0].items.map(i => i.title), ['Kopier', 'Zoom'])
  assert.deepEqual(filterShortcuts([g], 'sjelden')[0].items.map(i => i.title), ['Zoom'])
  assert.deepEqual(linkProblems([{ file: 'H.md', module: 'hurtigtaster', text }]), ['H.md, linje 7: Finner ikke «Borte.md»'])
})

test('tables: header, alignment, rows; a pipe inside a cell; searchable', () => {
  const text = '### Kort\nForside\n| Hvem | Nummer |\n| :-- | --: |\n| Brann | 110 |\n| a \\| b | 112\nEtter'
  const [card] = parseEntries(text)[0].entries
  assert.deepEqual(card.blocks, [
    { type: 'p', text: 'Forside' },
    { type: 'table', head: ['Hvem', 'Nummer'], align: ['', 'right'], rows: [['Brann', '110'], ['a | b', '112']] },
    { type: 'p', text: 'Etter' },
  ])
  assert.deepEqual(parseEntries('### A\n| x |\n| y |\n\n| z |')[0].entries[0].blocks, [
    { type: 'table', head: ['x'], align: [], rows: [['y']] },
    { type: 'table', head: ['z'], align: [], rows: [] },
  ])
  assert.deepEqual(searchEntries(parseEntries(text), '110').map(e => e.title), ['Kort'])
  // Rows are padded to the header's width when shown: a wide header times many short rows stops at the limit
  const wide = parseEntries(`### A\n${'|'.repeat(1001)}\n${'|\n'.repeat(1000)}`)[0].entries[0].blocks[0]
  assert.equal(wide.head.length * wide.rows.length, CELL_LIMIT)
})

test('A–Å sorts the groups and the entries in each; without groups, one per first letter with Å last', () => {
  const sorted = alphabetical(parseEntries('### Ute\n## Personvern\n### Åpne vekter\n### Anonymisering\n## KI\n### Benchmark'))
  assert.deepEqual(sorted.map(s => [s.title, s.entries.map(e => e.title)]), [['', ['Ute']], ['KI', ['Benchmark']], ['Personvern', ['Anonymisering', 'Åpne vekter']]])
  assert.deepEqual(alphabetical(parseEntries(sheet.replace(/^## .*$/gm, ''))).map(s => s.title), ['A', 'B', 'Å'])
})

test('search: one letter, words, tags', () => {
  const sections = parseEntries(sheet)
  assert.deepEqual(searchEntries(sections, 'b').map(e => e.title), ['Benchmark'])
  assert.deepEqual(searchEntries(sections, 'referansetest').map(e => e.title), ['Benchmark'])
  assert.deepEqual(searchEntries(sections, 'vekter').map(e => e.title), ['Åpne vekter'])
  assert.deepEqual(searchEntries(sections, '', ['ki']).map(e => e.title), ['Benchmark', 'Åpne vekter'])
})

test('inline Markdown', () => {
  assert.deepEqual(inline('Se **fet** og [side](https://example.no).'), [
    { type: 'text', text: 'Se ' }, { type: 'strong', text: 'fet' }, { type: 'text', text: ' og ' },
    { type: 'link', text: 'side', href: 'https://example.no' }, { type: 'text', text: '.' },
  ])
  assert.deepEqual(inline('[x](javascript:alert(1))'), [{ type: 'text', text: '[x](javascript:alert(1))' }])
})

test('the templates parse', () => {
  const shortcuts = read('../seed/maler/hurtigtaster.md')
  assert.equal(parseShortcuts(shortcuts, 'windows').length, 2)
  assert.equal(parseShortcuts(shortcuts, 'mac').flatMap(s => s.items).every(i => i.keys.length), true)
  assert.equal(parseEntries(read('../seed/maler/oppslag.md')).flatMap(s => s.entries).length, 9)
  for (const module of ['kort', 'steg']) {
    const entries = parseEntries(read(`../seed/maler/${module}.md`)).flatMap(s => s.entries)
    assert.ok(entries.length > 1 && entries.every(e => lead(e) && e.blocks.length > 1), module)
  }
  for (const module of MODULES) assert.match(read(`../seed/maler/${module}.md`), /^# \{navn\}\n/)
})

test('the seed setup is the default setup, with every text', () => {
  const seed = parseSetup(read('../seed/Oppsett.md'))
  const defaults = parseSetup('')
  assert.deepEqual(seed.problems, [])
  assert.deepEqual(seed.modules, defaults.modules)
  assert.deepEqual(seed.menu, defaults.menu)
  assert.deepEqual(seed.texts, TEXTS)
  const listed = read('../seed/Oppsett.md').split('## Tekster').at(-1).match(/^- [^|]+/gm).map(l => l.slice(2).trim())
  assert.deepEqual(listed, Object.keys(TEXTS))
  assert.deepEqual(read('../seed/Oppsett.md').match(/^- Navn: (.*)$/m)[1].split(', '), ICONS)
})

test('the seed colours, fonts and window are the stylesheet\'s and the config\'s', () => {
  const seed = parseSetup(read('../seed/Oppsett.md'))
  const css = read('../ui/style.css')
  assert.deepEqual(Object.keys(seed.colors), Object.keys(TOKENS))
  for (const [name, { light, dark }] of Object.entries(seed.colors)) {
    assert.ok(css.includes(`--${TOKENS[name]}-light: ${light};`) && css.includes(`--${TOKENS[name]}-dark: ${dark};`), name)
  }
  assert.ok(css.includes(`--font-text: "${seed.fonts.tekst}"`) && css.includes(`--font-keys: "${seed.fonts.taster}"`))
  assert.ok(css.includes(`--font-size: ${seed.fonts.størrelse}px;`))
  const [main] = JSON.parse(read('../src-tauri/tauri.conf.json')).app.windows
  assert.deepEqual([main.width, main.height], [seed.window.bredde, seed.window.høyde])
})

test('setup: modules in order, options, the same module twice', () => {
  const setup = parseSetup([
    '## Visninger', '- Ordliste | Oppslag | Ordliste.md', '- Taster | hurtigtaster | Taster.md | søk, system',
    '- Spørsmål | oppslag | Spørsmål og svar.md | søk, A-Å', '- Telefonliste | oppslag | Telefonliste.md | søk | Navn eller nummer',
    '- Lenker | oppslag | Lenker.md | | Finn en lenke', '- Liste | oppslag | Liste.md |', '## Meny', '- avslutt', '- ---', '- versjon',
  ].join('\n'))
  assert.deepEqual(setup.problems, [])
  assert.deepEqual(setup.modules.map(v => [v.name, v.module, v.file, v.options, v.placeholder]), [
    ['Ordliste', 'oppslag', 'Ordliste.md', ['søk', 'emneknagger', 'a–å'], ''],
    ['Taster', 'hurtigtaster', 'Taster.md', ['søk', 'system'], ''],
    ['Spørsmål', 'oppslag', 'Spørsmål og svar.md', ['søk', 'a–å'], ''],
    ['Telefonliste', 'oppslag', 'Telefonliste.md', ['søk'], 'Navn eller nummer'],
    ['Lenker', 'oppslag', 'Lenker.md', ['søk', 'emneknagger', 'a–å'], 'Finn en lenke'],
    ['Liste', 'oppslag', 'Liste.md', [], ''],
  ])
  assert.deepEqual(setup.menu, ['brukerveiledning', 'avslutt', '---', 'versjon'])
})

test('setup: cards across and down', () => {
  const setup = parseSetup('## Visninger\n- Kort | kort | Kort.md | søk, 3 i bredden, 2 I HØYDEN\n- Auto | kort | Auto.md | søk')
  assert.deepEqual(setup.problems, [])
  assert.deepEqual(setup.modules.map(v => [v.options, v.columns, v.rows]), [[['søk'], 3, 2], [['søk'], undefined, undefined]])
  assert.match(formatSetup(setup, '# Oppsett'), /- Kort \| kort \| Kort\.md \| søk, 3 i bredden, 2 i høyden\n- Auto \| kort \| Auto\.md \| søk\n/)
  assert.deepEqual(parseSetup('## Visninger\n- K | kort | K.md | 7 i bredden\n- O | oppslag | O.md | 2 i høyden').problems, [
    'Oppsett.md, linje 2: Antall kort i bredden må være et heltall fra 1 til 6',
    'Oppsett.md, linje 3: «2 i høyden» passer ikke til modulen oppslag',
  ])
})

test('setup: colours, fonts, window, icons and texts', () => {
  const setup = parseSetup([
    '## Farger', '- Aksent | #c00 | #f88', '- tekst | navy', '## Skrift', '- tekst | Georgia', '- størrelse | 16',
    '## Vindu', '- bredde | 600', '## Ikoner', '- logo | logo.svg', '- menylinje | prikk.png | farge', '## Tekster', '- navn | Verktøykassa',
    '- søk | Finn \\| filtrer',
  ].join('\n'))
  assert.deepEqual(setup.problems, [])
  assert.deepEqual(setup.colors, { aksent: { light: '#c00', dark: '#f88', line: 2 }, tekst: { light: 'navy', dark: 'navy', line: 3 } })
  assert.deepEqual(setup.fonts, { tekst: 'Georgia', størrelse: 16 })
  assert.deepEqual(setup.window, { bredde: 600 })
  assert.deepEqual(setup.icons, { logo: { file: 'logo.svg', color: false, line: 10 }, menylinje: { file: 'prikk.png', color: true, line: 11 } })
  assert.equal(setup.texts.navn, 'Verktøykassa')
  assert.equal(setup.texts['søk'], 'Finn | filtrer')
  assert.equal(setup.texts.lagre, 'Lagre')
})

test('setup problems name the line, and a bad line is left out', () => {
  const setup = parseSetup([
    '## Visninger', '- Kart | kart | Kart.md', '- Hemmelig | oppslag | ../hemmelig.md', '- Halv | oppslag',
    '- Taster | oppslag | Taster.md | tasteoppslag', '## Meny', '- slett alt', '## Farger', '- rosa | pink',
    '## Skrift', '- tekst | "x"; }', '## Vindu', '- bredde | 5000', '## Ikoner', '- menylinje | ikon.svg', '## Tema',
  ].join('\n'))
  assert.deepEqual(setup.problems, [
    'Oppsett.md, linje 2: «kart» er ikke en modul. Bruk hurtigtaster, oppslag, kort eller steg.',
    'Oppsett.md, linje 3: «../hemmelig.md» må være et filnavn som slutter på .md',
    'Oppsett.md, linje 4: Skriv navn, modul og fil, skilt med |',
    'Oppsett.md, linje 5: «tasteoppslag» passer ikke til modulen oppslag',
    'Oppsett.md, linje 7: «slett alt» er ikke et menyvalg',
    'Oppsett.md, linje 9: «rosa» er ikke en farge i oppsettet',
    'Oppsett.md, linje 11: Skriv navnet på skriften, bare bokstaver, tall, mellomrom og bindestrek',
    'Oppsett.md, linje 13: Bredde må være et heltall fra 320 til 1200',
    'Oppsett.md, linje 15: Skriv navnet på en .png-fil i samme mappe',
    'Oppsett.md, linje 16: «Tema» er ikke en del av oppsettet',
  ])
  assert.deepEqual(setup.modules.map(v => [v.name, v.options]), [['Taster', []]])
  assert.deepEqual(parseSetup('## Moduler\n').problems, ['Oppsett.md har ingen moduler'])
})

test('setup: the older names Visninger, kildedata and {visning} still read', () => {
  const setup = parseSetup('## Visninger\n- K | kort | K.md\n## Meny\n- kildedata\n## Tekster\n- visninger | Lister\n- kildedata | Fila {visning}')
  assert.deepEqual([setup.modules.map(v => v.name), setup.menu, setup.texts.moduler, setup.texts.innhold, setup.problems], [['K'], ['innhold'], 'Lister', 'Fila {fane}', []])
  assert.match(formatSetup(setup, '# Oppsett'), /\n## Moduler\n\n- K \| kort \| K\.md/)
})

test('setup: a menu without brukerveiledning gets it before avslutt, where it has that', () => {
  const menu = items => parseSetup(`## Meny\n${items.map(i => `- ${i}`).join('\n')}`).menu
  assert.deepEqual(menu(['innhold', '---', 'rediger', 'åpne mappe', 'oppsett', 'hurtigåpner', '---', 'avslutt', 'versjon']),
    ['innhold', '---', 'oppsett', '---', 'brukerveiledning', 'avslutt', 'versjon'])
  assert.deepEqual(menu(['innhold', 'avslutt']), ['innhold', 'brukerveiledning', 'avslutt'])
  assert.deepEqual(menu(['oppsett', 'brukerveiledning']), ['oppsett', 'brukerveiledning'])
  // «Tilpass» with all three off: its file names every text
  assert.deepEqual(parseSetup('## Meny\n- oppsett\n- avslutt\n## Tekster\n- brukerveiledning | Hjelp').menu, ['oppsett', 'avslutt'])
})

test('setup: menu items, texts and icons the app has dropped read without a warning, and saving drops them', () => {
  const setup = parseSetup('## Meny\n- visning\n- innhold\n- hurtigåpner\n## Ikoner\n- valgt | v.svg\n## Tekster\n- visning | Vis\n- a–å | A til Å\n- endre hurtigåpner | Endre')
  assert.deepEqual([setup.menu, setup.icons, setup.problems], [['innhold'], {}, []])
  assert.doesNotMatch(formatSetup(setup, '# Oppsett').split('## Meny')[1], /visning|hurtigåpner|valgt|a–å/)
})

test('setup: an older default text reads as today\'s', () => {
  const setup = parseSetup('## Tekster\n- innhold | Innhold {fane}\n- rediger | Se og endre i fila\n- oppsett | Tilpass\n- avslutt | Avslutt {navn}\n- tom | Ingenting')
  assert.equal(parseSetup('## Tekster\n- innhold | Importer/Eksporter').texts.innhold, TEXTS.innhold)
  assert.deepEqual([setup.texts.innhold, setup.texts.rediger, setup.texts.oppsett, setup.texts.avslutt, setup.texts.tom], [TEXTS.innhold, TEXTS.rediger, TEXTS.oppsett, TEXTS.avslutt, 'Ingenting'])
})

const guide = read('../BRUKERVEILEDNING.md')
const guideIds = new Set([...guide.matchAll(/^#{1,6}\s+(.*)$/gm)].map(m => slug(m[1])))
/** Link targets in the text; a code span shows a sample. */
const targets = text => [...text.replace(/`[^`\n]*`/g, '').matchAll(/\]\(([^)]+)\)/g)].map(m => m[1])

test('every #anchor in BRUKERVEILEDNING.md names a heading in it', () => {
  const anchors = targets(guide).filter(t => t.startsWith('#')).map(t => t.slice(1))
  assert.ok(anchors.length)
  assert.deepEqual(anchors.filter(a => !guideIds.has(a)), [])
})

test('the list at the top of BRUKERVEILEDNING.md links to every heading, in order, indented by level', () => {
  const list = guide.split(/^## /m)[0].split('\n').filter(line => /^\s*- /.test(line))
  const headings = [...guide.matchAll(/^(#{2,6})\s+(.*)$/gm)].map(([, marks, title]) => `${'  '.repeat(marks.length - 2)}- [${title}](#${slug(title)})`)
  assert.deepEqual(list, headings)
})

test('BRUKERVEILEDNING.md stands alone: a link out of it is a web address', () => {
  assert.deepEqual(targets(guide).filter(t => !/^(#|https:\/\/)/.test(t)), [])
})

test('every link from INSTALLERING.md to a place in the user guide names a heading in it', () => {
  const anchors = [...read('../INSTALLERING.md').matchAll(/BRUKERVEILEDNING\.md#([^)]+)/g)].map(m => m[1])
  assert.ok(anchors.length)
  assert.deepEqual(anchors.filter(a => !guideIds.has(a)), [])
})

test('INSTALLERING.md names the macOS version the app requires', () => {
  const major = JSON.parse(read('../src-tauri/tauri.conf.json')).bundle.macOS.minimumSystemVersion.split('.')[0]
  assert.match(read('../INSTALLERING.md'), new RegExp(`\\| Krav \\| macOS ${major} eller nyere \\|`))
})

test('the Store package: Windows build and data folder as for the zip, version and contents from the build', () => {
  const manifest = read('../store/AppxManifest.xml')
  assert.match(read('../INSTALLERING.md'), /\| Windows 11 versjon 25H2 eller nyere \|/)
  assert.match(manifest, /MinVersion="10\.0\.26200\.0"/) // 25H2
  assert.match(read('../src-tauri/src/main.rs'), /var_os\("APPDATA"\)[^\n]*\.join\("Trix"\)/)
  assert.match(manifest, /\$\(KnownFolder:RoamingAppData\)\\Trix</)
  assert.match(manifest, /Version="0\.0\.0\.0"/)
  assert.match(read('../.github/workflows/build.yml'), /Copy-Item dist\/Trix\/\* dist\/msix/)
})

test('the user guide comes with the app and the zip; the disk image holds only the app', () => {
  assert.equal(JSON.parse(read('../src-tauri/tauri.conf.json')).bundle.resources['../BRUKERVEILEDNING.md'], 'BRUKERVEILEDNING.md')
  assert.doesNotMatch(read('../scripts/sign.sh'), /\$STAGE\/BRUKERVEILEDNING/)
  assert.match(read('../.github/workflows/build.yml'), /Copy-Item BRUKERVEILEDNING\.md "dist\/Trix\/BRUKERVEILEDNING\.md"/)
})

test('setup: the dropped icon and text read without a warning', () => {
  const setup = parseSetup('## Ikoner\n- til toppen | a.svg\n## Tekster\n- til toppen | Opp')
  assert.deepEqual([setup.problems, setup.icons, 'til toppen' in setup.texts], [[], {}, false])
  assert.ok(!formatSetup(setup, '# Oppsett').includes('til toppen'))
})

test('file names stay in the data folder', () => {
  for (const name of ['Ordliste.md', 'Slik gjør du.md']) assert.ok(contentName(name), name)
  for (const name of ['../a.md', 'a/b.md', 'a\\b.md', 'C:a.md', '.a.md', 'a.txt', 'Oppsett.md']) assert.ok(!contentName(name), name)
  assert.ok(iconName('logo.svg') && iconName('ikon.PNG', 'menylinje'))
  assert.ok(!iconName('logo.svg', 'menylinje') && !iconName('../logo.png') && !iconName('logo.gif'))
})

test('the setup screen writes what the parser reads, under the file\'s own comment', () => {
  const seed = read('../seed/Oppsett.md')
  assert.equal(formatSetup(parseSetup(seed), setupHeader(seed)), seed)
  const text = [
    '# Oppsett', '<!--', '## Visninger', '- Ikke | en | linje.md', '-->', '', '## Visninger', '- Telefon \\| SMS | oppslag | Telefon.md | søk | Navn eller nummer',
    '## Vindu', '- type | vindu', '- bredde | 700', '## Farger', '- aksent | #c00', '## Ikoner', '- menylinje | prikk.png | farge', '- app | app.png',
    '## Tekster', '- søk | Finn \\| filtrer',
  ].join('\n')
  const setup = parseSetup(text)
  assert.deepEqual(setup.problems, [])
  assert.equal(setupHeader(text), '# Oppsett\n<!--\n## Visninger\n- Ikke | en | linje.md\n-->\n')
  const again = parseSetup(formatSetup(setup, setupHeader(text)))
  for (const part of ['modules', 'menu', 'fonts', 'window', 'texts']) assert.deepEqual(again[part], setup[part], part)
  assert.deepEqual(again.modules[0].name, 'Telefon | SMS')
  // A backslash needs no escape of its own: only one right before a pipe is read as one
  for (const name of ['a\\', 'a\\|b', 'x\\\\|y', '\\']) {
    const back = parseSetup(formatSetup({ ...setup, modules: [{ ...setup.modules[0], name }], texts: { søk: name } }, '# Oppsett'))
    assert.deepEqual([back.modules[0].name, back.texts.søk], [name, name], name)
  }
  assert.deepEqual(again.window, { type: 'vindu', bredde: 700 })
  assert.deepEqual(Object.keys(again.icons), ['menylinje', 'app'])
  assert.equal(again.icons.menylinje.color, true)
  assert.deepEqual(parseSetup('## Vindu\n- type | flytende').problems, ['Oppsett.md, linje 2: Vindustype må være panel eller vindu'])
  assert.deepEqual(parseSetup('## Ikoner\n- app | app.svg').problems, ['Oppsett.md, linje 2: Skriv navnet på en .png-fil i samme mappe'])
})

test('placeholders', () => {
  assert.equal(fill('Søk i {visning}, {ukjent}', { visning: 'Ordliste' }), 'Søk i Ordliste, {ukjent}')
})

test('contrast: WCAG ratio, problems below 4.5:1', () => {
  assert.equal(contrast([0, 0, 0], [255, 255, 255]), 21)
  assert.equal(contrast([255, 255, 255], [255, 255, 255]), 1)
  const good = { tekst: [0, 0, 0], bakgrunn: [255, 255, 255], flate: [255, 255, 255], dempet: [80, 80, 80], aksent: [0, 70, 106], 'på aksent': [255, 255, 255], lenke: [18, 97, 168],
    forside: [255, 255, 255], 'på forside': [0, 0, 0], bakside: [0, 70, 106], 'på bakside': [255, 255, 255], 'lenke på bakside': [143, 208, 255],
    'mine hurtigtaster': [251, 246, 239], 'maskinens hurtigtaster': [242, 246, 248] }
  assert.deepEqual(contrastProblems({ lys: good }), [])
  assert.deepEqual(contrastProblems({ mørk: { ...good, dempet: [170, 170, 170] } }), [
    'Oppsett.md: Dempet tekst på bakgrunnen har kontrast 2,3:1 i mørk modus. Den bør være minst 4,5:1.',
    'Oppsett.md: Dempet tekst på lister og felt har kontrast 2,0:1 i mørk modus. Den bør være minst 4,5:1.',
    'Oppsett.md: Dempet tekst på mine hurtigtaster har kontrast 2,2:1 i mørk modus. Den bør være minst 4,5:1.',
    'Oppsett.md: Dempet tekst på maskinens hurtigtaster har kontrast 2,1:1 i mørk modus. Den bør være minst 4,5:1.',
  ])
  assert.deepEqual(contrastProblems({ lys: { ...good, 'på bakside': [0, 0, 0] } }), [
    'Oppsett.md: Tekst på baksiden av kort har kontrast 2,0:1 i lys modus. Den bør være minst 4,5:1.',
  ])
  // 4.8:1 on flate itself, 4.0:1 on the accent-tinted shade an open entry has
  assert.deepEqual(contrastProblems({ lys: { ...good, tekst: [30, 41, 59], dempet: [100, 116, 139] } }), [
    'Oppsett.md: Dempet tekst på lister og felt har kontrast 4,0:1 i lys modus. Den bør være minst 4,5:1.',
    'Oppsett.md: Dempet tekst på mine hurtigtaster har kontrast 4,4:1 i lys modus. Den bør være minst 4,5:1.',
    'Oppsett.md: Dempet tekst på maskinens hurtigtaster har kontrast 4,4:1 i lys modus. Den bør være minst 4,5:1.',
  ])
  // 4.6:1 on white, 4.0:1 on its own hover tint
  assert.deepEqual(contrastProblems({ lys: { ...good, lenke: [0, 115, 230] } }).map(p => p.split(' har ')[0]), [
    'Oppsett.md: Lenker på bakgrunnen', 'Oppsett.md: Lenker på lister og felt', 'Oppsett.md: Lenker på mine hurtigtaster', 'Oppsett.md: Lenker på maskinens hurtigtaster',
  ])
  assert.deepEqual(contrastProblems({ mørk: { ...good, 'lenke på bakside': [255, 255, 255], bakside: [117, 152, 173], 'på bakside': [11, 18, 24] } }).map(p => p.split(' har ')[0]), ['Oppsett.md: Lenker på baksiden av kort'])
})

test('the default colours pass AA in both modes', () => {
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
  const { colors } = parseSetup(read('../seed/Oppsett.md'))
  const mode = side => Object.fromEntries(Object.entries(colors).map(([k, v]) => [k, hex(v[side])]))
  assert.deepEqual(contrastProblems({ lys: mode('light'), mørk: mode('dark') }), [])
})

test('merge adds missing groups and lines, keeps the user\'s lines', () => {
  const current = '# Hurtigtaster\r\n\r\n<!--\r\n## Ikke en gruppe\r\n-->\r\n\r\n## Redigering\r\n\r\n- Kopier | ctrl C\r\n- Lim inn | ctrl V\r\n\r\n## Trix\r\n\r\n- Søk | ctrl F\r\n'
  const imported = '## redigering\n- kopier | ctrl shift C\n- Angre | ctrl Z\n## Ikke en gruppe\n- Ny | ctrl N\n- Ny | ctrl M\n## Trix\n- Søk | ctrl F\n'
  assert.equal(mergeShortcuts(current, imported), [
    '# Hurtigtaster', '', '<!--', '## Ikke en gruppe', '-->', '', '## Redigering', '', '- Kopier | ctrl C', '- Lim inn | ctrl V',
    '- Angre | ctrl Z', '', '## Trix', '', '- Søk | ctrl F', '', '## Ikke en gruppe', '', '- Ny | ctrl N', '',
  ].join('\n'))
  assert.equal(mergeShortcuts('', '- A | F1\n## B\n- C | F2'), '- A | F1\n\n## B\n\n- C | F2\n')
  assert.equal(mergeShortcuts('## B\n- C | F2', '- A | F1'), '- A | F1\n\n## B\n- C | F2\n')
  assert.equal(mergeShortcuts('- A | F1\n## B', '- D | F3'), '- A | F1\n- D | F3\n## B\n')
  assert.equal(mergeShortcuts('## G\n- A | ctrl A\n  eller F1', '## G\n- C | F2'), '## G\n- A | ctrl A\n  eller F1\n- C | F2\n')
})

test('merge adds missing entries with all their lines, keeps the user\'s entries', () => {
  const current = '# Jukselapp\n\n## A\n\n### Avvik\nTekst.\n\nMer.\n#tag\n\n## B\n\n### Bit\nEn.\n'
  const imported = '## a\n### avvik\nAnnen.\n### Arkiv\nLagring.\n\nOgså: Lager\n\n# Slutt\nIkke med.\n## C\n### Cache\nMellomlager.\n'
  assert.equal(mergeEntries(current, imported), [
    '# Jukselapp', '', '## A', '', '### Avvik', 'Tekst.', '', 'Mer.', '#tag', '', '### Arkiv', 'Lagring.', '', 'Også: Lager',
    '', '## B', '', '### Bit', 'En.', '', '## C', '', '### Cache', 'Mellomlager.', '',
  ].join('\n'))
  assert.equal(mergeEntries('## B\n### C\nc', '### A\na'), '### A\na\n\n## B\n### C\nc\n')
  assert.equal(mergeEntries('## G\n### E\n- en\n  to', '## G\n### F\nf'), '## G\n### E\n- en\n  to\n\n### F\nf\n')
})

test('the Windows list parses whole', () => {
  const text = readFileSync(new URL('../system/Windows.md', import.meta.url), 'utf8')
  const sections = parseShortcuts(text, 'windows')
  const lines = text.split('\n').filter(l => l.startsWith('- ')).length
  assert.equal(sections.reduce((n, s) => n + s.items.length, 0), lines)
  for (const s of sections) assert.equal(new Set(s.items.map(i => i.title)).size, s.items.length, s.title)
})

test('shortcuts A–Å: groups and their lines, ungrouped lines first', () => {
  const sorted = sortShortcuts(parseShortcuts('- Ånd | F3\n- Bord | F4\n## Øvrig\n- B | F1\n- A | F2\n## Chrome\n- Å | F5', 'mac'))
  assert.deepEqual(sorted.map(s => [s.title, s.items.map(i => i.title)]), [
    ['', ['Bord', 'Ånd']], ['Chrome', ['Å']], ['Øvrig', ['A', 'B']],
  ])
})

test('inline: linear on a long line of unclosed marks', () => {
  const started = performance.now()
  for (const c of ['[', '*', '`', '**a', '[a](', '[a](https://x', '[a](b.md', 'b.md']) inline(c.repeat(200000))
  assert.ok(performance.now() - started < 1000)
  assert.deepEqual(inline('**a** *b* `c` [d](https://e.no)').map(s => s.type), ['strong', 'text', 'em', 'text', 'code', 'text', 'link'])
})

test('a link to a tab: a plain file name, with or without an anchor', () => {
  const href = text => inline(text).find(s => s.type === 'link')?.href
  assert.equal(href('[a](Steg.md)'), 'Steg.md')
  assert.equal(href('[a](Mine%20notater.MD#egen-plan)'), 'Mine%20notater.MD#egen-plan')
  for (const text of ['[a](../Steg.md)', '[a](mappe/Steg.md)', '[a](C:Steg.md)', '[a](javascript:x.md)', '[a](.skjult.md)', '[a](Steg.txt)']) {
    assert.equal(href(text), undefined, text)
  }
  assert.deepEqual(contentLink('Mine%20notater.md#egen%20plan'), { file: 'Mine notater.md', anchor: 'egen plan' })
  assert.deepEqual(contentLink('#husk'), { file: '', anchor: 'husk' })
  assert.deepEqual(contentLink('Steg.md#100%'), { file: 'Steg.md', anchor: '100%' })
  const tabs = [{ file: 'Kort.md' }, { file: 'Steg.md' }]
  assert.deepEqual([linkedTab(tabs, 'steg.MD', 0), linkedTab(tabs, '', 1), linkedTab(tabs, 'Borte.md', 0)], [1, 1, -1])
})

test('an anchor finds an entry, a heading in one or a group; in Hurtigtaster a group or a shortcut', () => {
  const text = '## Rutiner\n\n### Bortfall strøm\nTekst\n\n#### Gjør dette!\n- Sjekk\n\n### Brann\nTekst'
  assert.equal(findAnchor(text, 'kort', 'bortfall-strøm').entry.title, 'Bortfall strøm')
  assert.equal(findAnchor(text, 'kort', 'Bortfall strøm').entry.title, 'Bortfall strøm')
  const heading = findAnchor(text, 'steg', 'gjør-dette')
  assert.deepEqual([heading.entry.title, heading.anchor], ['Bortfall strøm', 'gjør-dette'])
  assert.deepEqual(findAnchor(text, 'oppslag', 'rutiner'), { group: true, anchor: 'rutiner' })
  assert.equal(findAnchor(text, 'kort', 'borte'), null)
  const keys = '## Møte\n- Kamera av og på | ctrl K | ⌘K\n- Bare Mac | | ⌘B'
  assert.deepEqual(findAnchor(keys, 'hurtigtaster', 'møte', 'mac'), { anchor: 'møte' })
  assert.deepEqual(findAnchor(keys, 'hurtigtaster', 'kamera-av-og-på', 'mac'), { anchor: 'kamera-av-og-på' })
  assert.equal(findAnchor(keys, 'hurtigtaster', 'bare-mac', 'windows'), null)
})

test('a link that leads nowhere names its file and line; a comment and the web are left out', () => {
  const tabs = [
    { file: 'Kort.md', module: 'kort', text: '<!-- [a](Borte.md) -->\n### A\nTekst\n\n[b](Steg.md#b)\n[c](Steg.md#borte)\n[d](Borte.md)\n[e](#a)\n[f](#borte)\n[g](https://e.no#borte)\n`[h](Borte.md)`' },
    { file: 'Steg.md', module: 'steg', text: '### B\nTekst' },
    { file: 'Hurtigtaster.md', module: 'hurtigtaster', text: '- [Bare Windows](Kort.md#a) | ctrl B |\n- Annen | ⌘A\n- [x](Hurtigtaster.md#bare-windows) | ⌘X' },
  ]
  assert.deepEqual(linkProblems(tabs), [
    'Kort.md, linje 6: Finner ikke «Steg.md#borte»',
    'Kort.md, linje 7: Finner ikke «Borte.md»',
    'Kort.md, linje 9: Finner ikke «#borte»',
  ])
  const seed = MODULES.map(module => ({ file: `${module}.md`, module, text: read(`../seed/maler/${module}.md`) }))
  assert.deepEqual(linkProblems(seed), [])
})

test('a link to a tab counts by its text: search, A–Å, a shortcut\'s name', () => {
  assert.equal(linkText('Se [rutinen](Steg.md#a) og [DSB](https://dsb.no)'), 'Se rutinen og [DSB](https://dsb.no)')
  assert.deepEqual(searchEntries(parseEntries('### A\nSe [rutinen](Steg.md#a)'), 'steg'), [])
  assert.equal(searchEntries(parseEntries('### A\nSe [rutinen](Steg.md#a)'), 'rutinen').length, 1)
  const [section] = parseShortcuts('- [Zebra](Oppslag.md#a) | ⌘Z\n- Bjørn | ⌘B', 'mac')
  assert.deepEqual(sortShortcuts([section])[0].items.map(i => i.title.slice(0, 2)), ['Bj', '[Z'])
  assert.deepEqual(filterShortcuts([section], 'oppslag'), [])
  assert.deepEqual(linkSegments('2 * 3 * [a](Steg.md)').map(s => s.type), ['text', 'link'])
})

test('A–Å sorts a shortcut by what shows, a link to the web as well', () => {
  const [section] = parseShortcuts('- [Zebra](https://z.no) | ⌘Z\n- [Apple](Steg.md) | ⌘A\n- Bjørn | ⌘B', 'mac')
  assert.deepEqual(sortShortcuts([section])[0].items.map(i => i.title), ['[Apple](Steg.md)', 'Bjørn', '[Zebra](https://z.no)'])
})

test('a link in a shortcut\'s name is checked as it shows; * and ` are characters there', () => {
  const tabs = [{ file: 'H.md', module: 'hurtigtaster', text: '- a*b [x](Borte.md) c*d | ⌘A\n- `[y](Borte.md)` | ⌘B\n## `[z](Borte.md)`\nEksempel: [v](Borte.md)\n- b | [w](Borte.md)' }]
  assert.deepEqual(linkProblems(tabs), ['H.md, linje 1: Finner ikke «Borte.md»', 'H.md, linje 2: Finner ikke «Borte.md»'])
})

test('an anchor of only signs names nothing', () => {
  assert.equal(findAnchor('- a | ⌘A', 'hurtigtaster', '!!!', 'mac'), null)
  assert.equal(findAnchor('### A\nTekst', 'kort', '!!!'), null)
  assert.deepEqual(linkProblems([{ file: 'H.md', module: 'hurtigtaster', text: '- a | ⌘A\n- [x](#!!!) | ⌘B' }]), ['H.md, linje 2: Finner ikke «#!!!»'])
})

test('an entry moves with its lines, within a group and to another, blank lines between', () => {
  const text = '# Liste\n<!-- format -->\n## A\n\n### En\nTekst\n<!-- merknad -->\n::: Mer\nInni\n:::\n\n### To\nTo.\n\n## B\n\n### Tre\nTre.\n'
  const lines = moveItem(text, 'oppslag', 4, { before: 16 })
  assert.equal(lines.text, '# Liste\n<!-- format -->\n## A\n\n### To\nTo.\n\n## B\n\n### En\nTekst\n<!-- merknad -->\n::: Mer\nInni\n:::\n\n### Tre\nTre.\n')
  assert.equal(lines.text.split('\n')[lines.line], '### En')
  const last = moveItem(text, 'oppslag', 4, { end: 2 })
  assert.equal(last.text, '# Liste\n<!-- format -->\n## A\n\n### To\nTo.\n\n### En\nTekst\n<!-- merknad -->\n::: Mer\nInni\n:::\n\n## B\n\n### Tre\nTre.\n')
  assert.equal(last.text.split('\n')[last.line], '### En')
  assert.equal(moveItem(text, 'oppslag', 16, { end: 2 }).text, '# Liste\n<!-- format -->\n## A\n\n### En\nTekst\n<!-- merknad -->\n::: Mer\nInni\n:::\n\n### To\nTo.\n\n### Tre\nTre.\n\n## B\n')
  const sections = parseEntries(moveItem(text, 'kort', 16, { before: 4 }).text)
  assert.deepEqual(sections.map(s => s.entries.map(e => e.title)), [['Tre', 'En', 'To']])
})

test('entries without a group or blank lines move; CRLF comes back as LF for save', () => {
  assert.equal(moveItem('### A\na\n### B\nb', 'steg', 2, { before: 0 }).text, '### B\nb\n\n### A\na\n')
  assert.equal(moveItem('### A\r\nx\r\n\r\n### B\r\ny\r\n', 'oppslag', 0, { end: -1 }).text, '### B\ny\n\n### A\nx\n')
})

test('a shortcut moves with the lines that continue it, into a box or another group', () => {
  const text = '## A\n- En | F1\n  fortsatt\n- To | F2\n::: Boks\n- Tre | F3\n:::\n## B\n- Fire | F4\n'
  const into = moveItem(text, 'hurtigtaster', 1, { before: 5 })
  assert.equal(into.text, '## A\n- To | F2\n::: Boks\n- En | F1\n  fortsatt\n- Tre | F3\n:::\n## B\n- Fire | F4\n')
  assert.equal(into.line, 3)
  assert.equal(moveItem(text, 'hurtigtaster', 8, { end: 0 }).text, '## A\n- En | F1\n  fortsatt\n- To | F2\n::: Boks\n- Tre | F3\n- Fire | F4\n:::\n## B\n')
  const [a, b] = parseShortcuts(moveItem(text, 'hurtigtaster', 3, { end: 7 }).text, 'windows')
  assert.deepEqual([a.items.map(i => i.title), b.items.map(i => i.title)], [['En', 'Tre'], ['Fire', 'To']])
})

test('a group moves with every line up to the next heading; items without a group stay first', () => {
  const text = '# H\n<!-- c -->\n\n## A\n- En | F1\n- To | F2\n\n## B\n- Tre | F3\n::: Boks\n- Fire | F4\n:::\n\n## C\n- Fem | F5'
  const up = moveGroup(text, 'hurtigtaster', 7, { before: 3 })
  assert.equal(up.text, '# H\n<!-- c -->\n\n## B\n- Tre | F3\n::: Boks\n- Fire | F4\n:::\n\n## A\n- En | F1\n- To | F2\n\n## C\n- Fem | F5\n')
  assert.equal(up.line, 3)
  const last = moveGroup(text, 'hurtigtaster', 3, { end: true })
  assert.equal(last.text, '# H\n<!-- c -->\n\n## B\n- Tre | F3\n::: Boks\n- Fire | F4\n:::\n\n## C\n- Fem | F5\n\n## A\n- En | F1\n- To | F2\n')
  assert.equal(last.text.split('\n')[last.line], '## A')
  const steg = '# Steg\n\n### Løs\nx\n\n## A\n\n### En\nTekst\n\n## B\n\n### To\nTo.\n'
  const sections = parseEntries(moveGroup(steg, 'steg', 10, { before: 5 }).text)
  assert.deepEqual(sections.map(s => [s.title, s.entries.map(e => e.title)]), [['', ['Løs']], ['B', ['To']], ['A', ['En']]])
})

test('flytt is an option of every module', () => {
  const setup = parseSetup(['## Moduler', ...MODULES.map(m => `- ${m} | ${m} | ${m}.md | søk, flytt`)].join('\n'))
  assert.deepEqual(setup.problems, [])
  assert.ok(setup.modules.every(v => v.options.includes('flytt')))
})
