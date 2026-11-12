// «Tilpass»: a window of its own. Each change shows in the main window at once, and «Lagre» writes `Oppsett.md`.

import {
  parseSetup, formatSetup, setupHeader, fill, MODULES, MENU, ICONS, PNG_ONLY, TEXTS, WINDOW, FONT_SIZE, FONT_PATTERN, OPTIONS,
  DEFAULT_OPTIONS, TOKENS, CARD_COUNT, contentName, iconName,
} from './parse.js'
import { h, svg, grip, drag } from './dom.js'

const { invoke } = window.__TAURI__.core
const { listen, emitTo } = window.__TAURI__.event
const win = window.__TAURI__.webviewWindow.getCurrentWebviewWindow()

const $ = id => document.getElementById(id)

const MODULE_NAMES = { hurtigtaster: 'Hurtigtaster', oppslag: 'Oppslag', kort: 'Kort', steg: 'Steg' }
const OPTION_NAMES = {
  'søk': 'Søkefelt', tasteoppslag: 'Slå opp hurtigtaster', system: 'Maskinens egne hurtigtaster', emneknagger: 'Emneknagger',
  flytt: 'Flytt med dra og slipp',
}
const VIEWS = { mine: 'Mine', system: 'Maskinens', begge: 'Begge' }
const MODIFIERS = ['Meta', 'Control', 'Alt', 'Shift']
// The colours by where they show, under the names «Tilpass» gives them
const COLOR_GROUPS = [
  ['Generelt', { bakgrunn: 'Bakgrunn', flate: 'Lister og felt', linje: 'Linjer', tekst: 'Tekst', dempet: 'Dempet tekst' }],
  ['Knapper', { aksent: 'Farge', 'på aksent': 'Tekst på knapper' }],
  ['Lenker', { lenke: 'Farge' }],
  ['Hurtigtaster', { 'mine hurtigtaster': 'Mine', 'maskinens hurtigtaster': 'Maskinens' }],
  ['Kort', { forside: 'Forside', 'på forside': 'Tekst på forsiden', bakside: 'Bakside', 'på bakside': 'Tekst på baksiden', 'lenke på bakside': 'Lenker på baksiden' }],
]
const ICON_NAMES = {
  logo: 'Logo', app: 'Vinduet (Windows)', menylinje: 'Menylinjen (Mac) og oppgavelinjen (Windows)', meny: 'Flere valg', 'søk': 'Søk',
  'tøm': 'Tøm søk', tasteoppslag: 'Slå opp hurtigtast', tilbake: 'Tilbake', undermeny: 'Undermeny', fjern: 'Fjern',
  snu: 'Snu kortet', 'lås': 'Flytt innhold, låst', 'lås opp': 'Flytt innhold, låst opp',
}
const FONTS = ['Syne', 'Inter', 'Georgia', 'Helvetica', 'Arial', 'Verdana', 'Times New Roman', 'Segoe UI', 'Calibri']
const REMOVE = ['M18 6l-12 12', 'M6 6l12 12']

/** `Oppsett.md` as last read or written, for the changed-on-disk check. */
let original = ''
let draft = null
/** Menu items in their order, the ones left out last: { key, on }. */
let menuRows = []
let dirty = false
let discarding = false
let open = new Set()
/** The main window's view and hotkey on this device: { os, hotkey, view }. */
let device = null
let recording = false

const t = (key, values) => fill(draft.texts[key], { navn: draft.texts.navn, ...values })
const mod = e => (/Mac/.test(navigator.userAgent) ? e.metaKey : e.ctrlKey)

async function start() {
  original = await invoke('read_setup')
  draft = parseSetup(original)
  const problems = draft.problems
  draft.problems = []
  menuRows = [
    ...draft.menu.map(key => ({ key, on: true })),
    ...MENU.filter(key => key !== '---' && !draft.menu.includes(key)).map(key => ({ key, on: false })),
  ]
  dirty = false
  discarding = false
  // «Avbryt» and «Lagre» only with changes; without, Esc or the window's close button
  $('setup-save').parentElement.hidden = true
  document.title = t('oppsett')
  win.setTitle(document.title)
  $('setup-title').textContent = t('oppsett')
  $('setup-save').textContent = t('lagre')
  $('setup-cancel').textContent = t('avbryt')
  show(problems)
  render()
  emitTo('main', 'device-wanted')
}

/** Closes the window; the main window reads the files again. A first try with unsaved changes asks to discard them. */
function close() {
  if (dirty && !discarding) {
    discarding = true
    $('setup-cancel').textContent = t('forkast')
    $('setup-cancel').focus()
    return
  }
  dirty = false
  win.close()
}

/** Writes `Oppsett.md` through the same changed-on-disk check as the editor. */
async function save() {
  const text = formatSetup(draft, setupHeader(original))
  try {
    original = await invoke('save_setup', { original, text })
    dirty = false
    win.close()
  } catch (error) {
    show([error === 'changed' ? t('endret utenfor') : String(error)])
  }
}

function show(problems) {
  $('setup-problems').replaceChildren(...problems.map(p => h('p', {}, p)))
}

/** Each change: the main window shows the draft; `again` builds the screen anew after a change in its structure. */
function change(again) {
  dirty = true
  discarding = false
  $('setup-save').parentElement.hidden = false
  $('setup-cancel').textContent = t('avbryt')
  if (again) render()
  emitTo('main', 'preview', draft)
}

// Building blocks of the screen

function render() {
  const scroll = $('setup-body').scrollTop
  $('setup-body').replaceChildren(
    section('moduler', 'Moduler', modules()),
    section('meny', 'Meny', menu()),
    section('maskinen', 'Denne maskinen', h('div', { id: 'setup-device' }, deviceFields())),
    section('farger', 'Farger', colors()),
    section('skrift', 'Skrift og vindu', fonts()),
    section('ikoner', 'Ikoner', icons()),
    section('tekster', 'Tekster', texts()),
    h('button', { class: 'link', onclick: () => invoke('open_setup_file').catch(e => show([String(e)])) }, 'Åpne Oppsett.md'),
  )
  $('setup-body').scrollTop = scroll
}

function section(id, title, body) {
  const details = h('details', { open: open.has(id) }, h('summary', {}, title), h('div', { class: 'setup-section' }, body))
  details.addEventListener('toggle', () => { if (details.open) open.add(id); else open.delete(id) })
  return details
}

const field = (label, control) => h('label', { class: 'field' }, h('span', {}, label), control)

function checkbox(label, checked, onchange) {
  return h('label', { class: 'check' },
    h('input', { type: 'checkbox', checked, onchange: e => onchange(e.target.checked) }), label)
}

function iconButton(label, paths, onclick, disabled) {
  return h('button', { class: 'icon-button', 'aria-label': label, title: label, onclick, disabled }, svg(paths))
}

/** Rows that move by dragging the grip, or with the arrow keys on it; the grip keeps focus. */
function rows(items, row, apply) {
  const to = (i, j) => items[j] && (() => {
    const at = [...document.querySelectorAll('.rows')].indexOf(list)
    apply(swap(items, i, j))
    document.querySelectorAll('.rows')[at]?.children[j]?.querySelector('.handle')?.focus()
  })
  const list = h('ol', { class: 'rows' }, items.map((item, i) => h('li', { class: 'row', 'data-index': i },
    grip('Flytt', to(i, i - 1), to(i, i + 1)),
    h('div', { class: 'row-main' }, row(item, i)))))
  list.addEventListener('pointerdown', e => {
    const handle = e.target.closest('.handle')
    if (!handle) return
    const dragged = handle.closest('li')
    const move = ev => {
      const after = [...list.children].filter(r => r !== dragged).find(r => {
        const box = r.getBoundingClientRect()
        return ev.clientY < box.top + box.height / 2
      })
      list.insertBefore(dragged, after ?? null)
    }
    drag(dragged, move, () => {
      const order = [...list.children].map(r => Number(r.dataset.index))
      if (order.some((n, i) => n !== i)) apply(order.map(n => items[n]))
    })
  })
  return list
}

function swap(items, a, b) {
  const copy = [...items];
  [copy[a], copy[b]] = [copy[b], copy[a]]
  return copy
}

function unique(base, taken) {
  let name = base
  for (let n = 2; taken.includes(name.toLocaleLowerCase('nb')); n++) name = `${base} ${n}`
  return name
}

function modules() {
  const list = rows(draft.modules, moduleRow, order => { draft.modules = order; change(true) })
  const choice = h('select', { 'aria-label': 'Modul' }, MODULES.map(k => h('option', { value: k }, MODULE_NAMES[k])))
  const add = () => {
    const name = unique(MODULE_NAMES[choice.value], draft.modules.map(v => v.name.toLocaleLowerCase('nb')))
    const file = unique(name, draft.modules.map(v => v.file.toLocaleLowerCase('nb').replace(/\.md$/, '')))
    draft.modules.push({ name, module: choice.value, file: `${file}.md`, options: [...DEFAULT_OPTIONS[choice.value]], placeholder: '', fresh: true })
    change(true)
  }
  return [list, h('div', { class: 'add' }, choice, h('button', { class: 'button', onclick: add }, 'Legg til modul'))]
}

function moduleRow(v, i) {
  const file = h('input', {
    value: v.file, 'aria-label': 'Fil', spellcheck: 'false',
    onchange: e => {
      const ok = contentName(e.target.value.trim())
      e.target.setAttribute('aria-invalid', !ok)
      if (ok) { v.file = e.target.value.trim(); delete v.fresh; change() }
    },
  })
  const name = h('input', {
    value: v.name, 'aria-label': 'Navn på fanen',
    oninput: e => {
      v.name = e.target.value
      // A new tab's file follows its name until the user names the file.
      const stem = v.name.replace(/[\\/:*?"<>|]/g, '').trim().replace(/^\.+/, '')
      if (v.fresh && stem && contentName(`${stem}.md`)) { v.file = `${stem}.md`; file.value = v.file }
      if (v.name.trim()) change()
    },
  })
  return [
    h('div', { class: 'row-line' },
      name,
      h('select', {
        'aria-label': 'Modul',
        onchange: e => { v.module = e.target.value; v.options = [...DEFAULT_OPTIONS[v.module]]; change(true) },
      }, MODULES.map(k => h('option', { value: k, selected: k === v.module }, MODULE_NAMES[k]))),
      iconButton(`Fjern ${v.name}`, REMOVE, () => { draft.modules.splice(i, 1); change(true) })),
    h('div', { class: 'checks' }, OPTIONS[v.module].filter(o => o !== 'a–å').map(o => checkbox(OPTION_NAMES[o], v.options.includes(o), on => {
      v.options = OPTIONS[v.module].filter(x => (x === o ? on : v.options.includes(x)))
      change(o === 'søk' || o === 'system')
    }))),
    field('Sortering', h('select', {
      onchange: e => { v.options = OPTIONS[v.module].filter(x => (x === 'a–å' ? e.target.value === 'az' : v.options.includes(x))); change() },
    }, h('option', { value: 'file' }, 'Rekkefølgen i fila'), h('option', { value: 'az', selected: v.options.includes('a–å') }, 'A–Å'))),
    ...(v.module !== 'kort' ? [] : [['columns', 'Kort i bredden'], ['rows', 'Kort i høyden']]).map(([prop, label]) => field(label, h('select', {
      // null, not undefined: the preview event is JSON, and «Automatisk» must reach the main window
      onchange: e => { v[prop] = Number(e.target.value) || null; change() },
    }, h('option', { value: '' }, 'Automatisk'), Array.from({ length: CARD_COUNT[1] - CARD_COUNT[0] + 1 }, (_, n) => n + CARD_COUNT[0])
      .map(n => h('option', { value: n, selected: v[prop] === n }, String(n)))))),
    v.options.includes('søk') && field('Tekst i søkefeltet', h('input', {
      value: v.placeholder, placeholder: t('søk'), oninput: e => { v.placeholder = e.target.value.trim(); change() },
    })),
    field('Fil', file),
  ]
}

function menuLabel(key) {
  const labels = {
    innhold: t('innhold', { fane: '' }).trim(), rediger: t('rediger', { fane: '‹fane›' }), 'åpne mappe': t('åpne mappe'), oppsett: t('oppsett'),
    brukerveiledning: t('brukerveiledning'), avslutt: t('avslutt'), versjon: 'Versjon', '---': 'Skillelinje',
  }
  return labels[key]
}

function menu() {
  const apply = order => {
    menuRows = order
    draft.menu = menuRows.filter(r => r.on || r.key === '---').map(r => r.key)
    change(true)
  }
  const list = rows(menuRows, (r, i) => [h('div', { class: 'row-line' },
    r.key === '---'
      ? [h('span', { class: 'separator' }, menuLabel(r.key)), iconButton('Fjern skillelinjen', REMOVE, () => apply(menuRows.filter((_, n) => n !== i)))]
      : checkbox(menuLabel(r.key), r.on, on => { r.on = on; apply(menuRows) }))], apply)
  list.classList.add('grouped')
  return [list, h('div', { class: 'add' }, h('button', { class: 'button', onclick: () => apply([...menuRows, { key: '---', on: true }]) }, 'Legg til skillelinje'))]
}

// This device: the view and the hotkey take effect at once, through the main window, and never reach `Oppsett.md`.

function deviceFields() {
  if (!device) return []
  const system = draft.modules.some(v => v.module === 'hurtigtaster' && v.options.includes('system'))
  return [
    system && h('div', { class: 'field', role: 'radiogroup', 'aria-labelledby': 'setup-view' },
      h('span', { id: 'setup-view' }, 'Hurtigtaster som vises'),
      h('div', { class: 'checks' }, Object.entries(VIEWS).map(([view, label]) => h('label', { class: 'check' }, h('input', {
        type: 'radio', name: 'setup-view', checked: device.view === view, onchange: () => emitTo('main', 'set-view', view),
      }), label)))),
    h('div', { class: 'field' },
      h('span', { id: 'setup-hotkey' }, 'Hurtigåpner'),
      h('div', { class: 'row-line' },
        h('span', { class: 'hotkey-keys' }, recording ? 'Trykk ny hurtigtast …' : device.hotkey || 'Ingen'),
        h('button', {
          id: 'setup-hotkey-button', class: 'button', 'aria-describedby': 'setup-hotkey',
          onclick: () => { recording = !recording; renderDevice() },
        }, recording ? t('avbryt') : 'Endre'))),
  ]
}

function renderDevice() {
  const focused = document.activeElement?.id
  $('setup-device')?.replaceChildren(...deviceFields().filter(Boolean))
  if (focused) $(focused)?.focus()
}

/** As the main window's menu read it: ⌘ or Ctrl is required, Backspace removes the hotkey. */
function recordHotkey(e) {
  if (e.key === 'Tab') { recording = false; return renderDevice() }
  e.preventDefault()
  if (e.key === 'Escape') { recording = false; return renderDevice() }
  if (e.key === 'Backspace' && !e.metaKey && !e.ctrlKey && !e.altKey) return sendHotkey('')
  if (MODIFIERS.includes(e.key) || !(e.metaKey || e.ctrlKey)) return
  const parts = [e.metaKey && (device.os === 'mac' ? 'Command' : 'Super'), e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift', e.code]
  sendHotkey(parts.filter(Boolean).join('+'))
}

function sendHotkey(hotkey) {
  recording = false
  emitTo('main', 'set-hotkey', hotkey)
}

/** The colour as #rrggbb for a colour field: the setup's, or the stylesheet's own. */
function hex(name, mode) {
  const value = draft.colors[name]?.[mode === 'light' ? 'light' : 'dark']
    ?? getComputedStyle(document.documentElement).getPropertyValue(`--${TOKENS[name]}-${mode}`).trim()
  const probe = h('span', { hidden: true })
  document.body.append(probe)
  probe.style.color = value
  const color = getComputedStyle(probe).color
  probe.remove()
  const numbers = color.match(/[\d.]+/g).slice(0, 3).map(Number)
  const rgb = color.startsWith('color(') ? numbers.map(n => n * 255) : numbers
  return `#${rgb.map(n => Math.round(n).toString(16).padStart(2, '0')).join('')}`
}

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i

function colors() {
  // A picker and its hex code: either one sets the colour and shows in the other.
  const input = (name, title, mode) => {
    const label = `${title}, ${mode === 'light' ? 'lys' : 'mørk'} modus`
    const set = value => {
      draft.colors[name] = { light: hex(name, 'light'), dark: hex(name, 'dark'), [mode]: value }
      change()
    }
    const picker = h('input', {
      type: 'color', value: hex(name, mode), 'aria-label': label,
      oninput: e => { code.value = e.target.value; code.removeAttribute('aria-invalid'); set(e.target.value) },
    })
    const code = h('input', {
      class: 'hex', value: picker.value, maxlength: 7, spellcheck: 'false', 'aria-label': `${label}, hex-kode`,
      oninput: e => {
        const match = e.target.value.trim().match(HEX)
        e.target.setAttribute('aria-invalid', !match)
        if (!match) return
        const digits = match[1].toLowerCase()
        picker.value = `#${digits.length === 3 ? [...digits].map(d => d + d).join('') : digits}`
        set(picker.value)
      },
      onchange: e => { e.target.value = picker.value; e.target.removeAttribute('aria-invalid') },
    })
    return h('span', { class: 'color' }, picker, code)
  }
  return [
    h('table', { class: 'colors' },
      h('thead', {}, h('tr', {}, h('th', {}), h('th', {}, 'Lys'), h('th', {}, 'Mørk'))),
      COLOR_GROUPS.map(([group, names]) => h('tbody', {},
        h('tr', {}, h('th', { class: 'group', colspan: 3, scope: 'colgroup' }, group)),
        Object.entries(names).map(([name, label]) => h('tr', {},
          h('th', { scope: 'row' }, label), h('td', {}, input(name, `${group}: ${label}`, 'light')), h('td', {}, input(name, `${group}: ${label}`, 'dark'))))))),
    h('div', { class: 'add' }, h('button', { class: 'button', onclick: () => { draft.colors = {}; change(true) } }, 'Bruk standardfargene')),
  ]
}

function fonts() {
  const font = key => h('input', {
    value: draft.fonts[key] ?? '', list: 'setup-fonts', placeholder: key === 'tekst' ? 'Syne' : 'Inter', spellcheck: 'false',
    oninput: e => {
      const value = e.target.value.trim()
      e.target.setAttribute('aria-invalid', Boolean(value) && !FONT_PATTERN.test(value))
      if (!value) delete draft.fonts[key]
      else if (FONT_PATTERN.test(value)) draft.fonts[key] = value
      else return
      change()
    },
  })
  const number = (target, key, [min, max], fallback) => h('input', {
    type: 'number', min, max, value: target[key] ?? fallback,
    onchange: e => {
      const value = Number(e.target.value)
      const ok = Number.isInteger(value) && value >= min && value <= max
      e.target.setAttribute('aria-invalid', !ok)
      if (ok) { target[key] = value; change() }
    },
  })
  const type = draft.window.type ?? 'panel'
  const radio = (value, label) => h('label', { class: 'check' }, h('input', {
    type: 'radio', name: 'setup-window', checked: type === value, onchange: () => { draft.window.type = value; change() },
  }), label)
  return [
    h('datalist', { id: 'setup-fonts' }, FONTS.map(f => h('option', { value: f }))),
    field('Skrift', font('tekst')),
    field('Skrift på taster', font('taster')),
    field('Størrelse', number(draft.fonts, 'størrelse', FONT_SIZE, 14)),
    h('div', { class: 'field', role: 'radiogroup', 'aria-labelledby': 'setup-window-type' },
      h('span', { id: 'setup-window-type' }, 'Vindustype'), h('div', { class: 'checks' }, radio('panel', 'Panel ved ikonet'), radio('vindu', 'Vanlig vindu'))),
    field('Bredde', number(draft.window, 'bredde', WINDOW.bredde, 420)),
    field('Høyde', number(draft.window, 'høyde', WINDOW.høyde, 600)),
  ]
}

async function addIcon(key, name, bytes) {
  if (!iconName(name, key)) {
    show([PNG_ONLY.includes(key) ? `${name}: Velg en .png-fil` : `${name}: Velg en .svg- eller .png-fil`])
    return
  }
  try {
    const file = await invoke('add_icon', { name, bytes: Array.from(new Uint8Array(bytes)) })
    draft.icons[key] = { file, color: draft.icons[key]?.color ?? false }
    change(true)
  } catch (error) {
    show([String(error)])
  }
}

function icons() {
  return h('ul', { class: 'rows grouped' }, ICONS.map(key => {
    const chooser = h('input', {
      type: 'file', hidden: true, accept: PNG_ONLY.includes(key) ? '.png' : '.svg,.png',
      onchange: async e => { const f = e.target.files[0]; if (f) addIcon(key, f.name, await f.arrayBuffer()) },
    })
    const set = draft.icons[key]
    return h('li', { class: 'row icon-row', 'data-drop': `icon:${key}` },
      h('div', { class: 'row-main' },
        h('div', { class: 'row-line' },
          h('span', { class: 'icon-name' }, ICON_NAMES[key], h('span', { class: 'icon-file' }, set?.file ?? 'Standard')),
          chooser,
          h('button', { class: 'button', onclick: () => chooser.click() }, 'Velg fil …'),
          set && iconButton(`Bruk standard for ${ICON_NAMES[key]}`, REMOVE, () => { delete draft.icons[key]; change(true) })),
        set && key === 'menylinje' && checkbox('Behold fargene', set.color, on => { set.color = on; change() })))
  }))
}

function texts() {
  return Object.keys(TEXTS).map(key => field(key, h('input', {
    value: draft.texts[key] === TEXTS[key] ? '' : draft.texts[key], placeholder: TEXTS[key],
    oninput: e => { draft.texts[key] = e.target.value || TEXTS[key]; change() },
  })))
}

/** Files dropped from Finder or Explorer: an icon on its row. */
async function dropped({ type, paths, position }) {
  document.querySelectorAll('.drop-target').forEach(el => el.classList.remove('drop-target'))
  if (type === 'leave') return
  const at = position && document.elementFromPoint(position.x / devicePixelRatio, position.y / devicePixelRatio)?.closest('[data-drop]')
  if (type === 'over' || type === 'enter') {
    at?.classList.add('drop-target')
    return
  }
  if (type !== 'drop' || !at || !paths?.length) return
  const path = paths[0]
  const key = at.dataset.drop.split(':')[1]
  try {
    const bytes = await invoke('read_dropped', { path })
    await addIcon(key, path.split(/[\\/]/).pop(), bytes)
  } catch (error) {
    show([String(error)])
  }
}

$('setup-save').addEventListener('click', save)
$('setup-cancel').addEventListener('click', close)

document.addEventListener('keydown', e => {
  if (recording) return recordHotkey(e)
  if (mod(e) && e.key.toLowerCase() === 's') { e.preventDefault(); if (dirty) save() }
  else if ((mod(e) && e.key.toLowerCase() === 'w') || (e.key === 'Escape' && !e.target.closest('input, select'))) { e.preventDefault(); close() }
})

document.addEventListener('contextmenu', e => {
  if (!e.target.closest('input, textarea')) e.preventDefault()
})

win.onCloseRequested(e => {
  if (dirty && !discarding) {
    e.preventDefault()
    close()
  }
})

// The main window's warnings for the draft: contrast and icons it could not read.
win.listen('problems', e => show(e.payload))
win.listen('device', ({ payload }) => {
  device = payload
  if (payload.error) show([payload.error])
  renderDevice()
})
// `Oppsett.md` changed in an editor: shown here too, unless this window holds changes of its own.
listen('files-changed', () => { if (!dirty) start() })
window.__TAURI__.webview.getCurrentWebview().onDragDropEvent(event => dropped(event.payload))

start()
