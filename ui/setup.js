// «Tilpass»: a window of its own. Each change shows in the main window at once, and «Lagre» writes `Oppsett.md`.

import {
  parseSetup, formatSetup, setupHeader, fill, MODULES, MENU, COLORS, PNG_ONLY, TEXTS, WINDOW, FONT_SIZE, FONT_PATTERN, OPTIONS,
  DEFAULT_OPTIONS, TOKENS, CARD_COUNT, contentName, iconName,
} from './parse.js'
import { h, svg, grip, drag } from './dom.js'
import { ICON_PATHS } from './icons.js'
import { MODULE_NAMES, OPTION_NAMES, COLOR_GROUPS, ICON_GROUPS, MENU_TEXTS, TEXT_GROUPS } from './labels.js'

const { invoke } = window.__TAURI__.core
const { listen, emit, emitTo } = window.__TAURI__.event
const win = window.__TAURI__.webviewWindow.getCurrentWebviewWindow()

const $ = id => document.getElementById(id)

const PAGES = { faner: ['Faner', tabs], meny: ['Meny', menu], utseende: ['Utseende', looks], vindu: ['Vindu', windowPage], tekster: ['Tekster', texts] }
/** Modules that read the same file format, so a tab can change between them. */
const SAME_FORMAT = ['oppslag', 'kort', 'steg']
const MODIFIERS = ['Meta', 'Control', 'Alt', 'Shift']
const FONTS = ['IBM Plex Sans', 'Georgia', 'Helvetica', 'Arial', 'Verdana', 'Times New Roman', 'Segoe UI', 'Calibri']

/** `Oppsett.md` as last read or written, for the changed-on-disk check. */
let original = ''
/** The draft as last read or written, to tell whether anything differs. */
let saved = ''
let draft = null
/** Menu items in their order, the ones left out last: { key, on }. */
let menuRows = []
let dirty = false
/** The window was asked to close with unsaved changes. */
let asking = false
let page = 'faner'
/** The module whose settings show. */
let openTab = null
let dark = matchMedia('(prefers-color-scheme: dark)').matches
let textQuery = ''
/** The setup's own icons as data URLs, by file name. */
let iconUrls = {}
/** The main window's hotkey on this device: { os, hotkey }. */
let device = null
let recording = false

const t = (key, values) => fill(draft.texts[key], { navn: draft.texts.navn, ...values })
const mod = e => (/Mac/.test(navigator.userAgent) ? e.metaKey : e.ctrlKey)

/** What the main window shows meanwhile: the mode whose colours are edited, the menu, the tab just opened. */
const view = tab => ({ dark: page === 'utseende' ? dark : null, menu: page === 'meny', tab: tab ?? null })

async function start() {
  original = await invoke('read_setup')
  draft = parseSetup(original)
  const problems = draft.problems
  draft.problems = []
  menuRows = [
    ...draft.menu.map(key => ({ key, on: true })),
    ...MENU.filter(key => key !== '---' && !draft.menu.includes(key)).map(key => ({ key, on: false })),
  ]
  saved = formatSetup(draft, '')
  dirty = false
  asking = false
  openTab = null
  show(problems)
  render()
  emitTo('main', 'device-wanted')
}

/** Closes the window; the main window reads the files again. With unsaved changes it asks first. */
function close() {
  if (!dirty) return win.close()
  asking = true
  renderFoot()
  $('setup-save').focus()
}

/** Writes `Oppsett.md` through the same changed-on-disk check as the editor. */
async function save() {
  const text = formatSetup(draft, setupHeader(original))
  const closing = asking
  try {
    original = await invoke('save_setup', { original, text })
  } catch (error) {
    stay()
    renderFoot()
    return show([error === 'changed' ? 'Oppsettet er endret utenfor appen. Forkast endringene for å lese det på nytt.' : String(error)])
  }
  saved = formatSetup(parseSetup(text), '')
  draft.modules.forEach(v => delete v.fresh)
  settled(closing)
}

async function discard() {
  const closing = asking
  if (!closing) await start()
  settled(closing)
}

/** Saved or discarded: the main window reads the files, and the window closes if that was asked. */
function settled(closing) {
  dirty = !closing && formatSetup(draft, '') !== saved
  if (closing) return win.close()
  renderFoot()
  if (!document.activeElement || document.activeElement === document.body) focusOn(`page:${page}`)
  sendDraft()
}

/** The draft while it differs from the file; else the main window reads the file again. */
function sendDraft() {
  if (dirty) emitTo('main', 'preview', draft)
  else emitTo('main', 'restore', view())
}

/** The window stays open after all, and so does the app if «Avslutt» asked. */
function stay() {
  if (!asking) return
  asking = false
  emit('stay')
}

function show(problems) {
  $('setup-problems').replaceChildren(...problems.map(p => h('p', {}, p)))
}

/** Each change: the main window shows the draft; `again` builds the page anew after a change in its structure. */
function change(again) {
  dirty = formatSetup(draft, '') !== saved
  stay()
  if (again) render()
  else renderFoot()
  sendDraft()
}

// Building blocks of the page

const focusOn = key => document.querySelector(`[data-focus="${CSS.escape(key)}"]`)?.focus()

function render() {
  const focused = document.activeElement?.dataset.focus
  const scroll = $('setup-body').scrollTop
  document.title = t('oppsett')
  win.setTitle(document.title)
  $('setup-title').textContent = document.title
  const keys = Object.keys(PAGES)
  $('setup-tabs').replaceChildren(...keys.map((key, i) => h('button', {
    role: 'tab', id: `page-${key}`, 'aria-selected': key === page, 'aria-controls': 'setup-body', tabindex: key === page ? 0 : -1, 'data-focus': `page:${key}`,
    onclick: () => goTo(key),
    onkeydown: e => {
      const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
      if (!by) return
      const next = keys[(i + by + keys.length) % keys.length]
      goTo(next)
      focusOn(`page:${next}`)
    },
  }, PAGES[key][0])))
  $('setup-body').setAttribute('aria-labelledby', `page-${page}`)
  $('setup-body').replaceChildren(...PAGES[page][1]().flat(Infinity).filter(Boolean))
  $('setup-body').scrollTop = scroll
  renderFoot()
  if (focused) focusOn(focused)
}

function goTo(key) {
  page = key
  recording = false
  render()
  $('setup-body').scrollTop = 0
  emitTo('main', 'view', view())
}

/** «Forkast endringene» and «Lagre» only with changes. */
function renderFoot() {
  const focused = document.activeElement?.id
  $('setup-foot').replaceChildren(
    asking ? h('span', { role: 'alert' }, 'Vil du lagre endringene?')
      : h('button', { class: 'link', onclick: () => invoke('open_setup_file').catch(e => show([String(e)])) }, 'Åpne oppsettet som tekstfil'),
    ...(dirty ? [
      h('button', { id: 'setup-discard', class: 'button', onclick: discard }, t('forkast')),
      h('button', { id: 'setup-save', class: 'button primary', onclick: save }, t('lagre')),
    ] : []))
  if (focused) $(focused)?.focus()
}

const heading = text => h('h2', {}, text)

/** A name and its control; a click on the name reaches the field. */
const line = (name, ...control) => h('label', { class: 'line' }, h('span', { class: 'name' }, name), h('span', { class: 'control' }, ...control))

const choices = (name, options, value, pick) => h('div', { class: 'line', role: 'group', 'aria-label': name }, h('span', { class: 'name' }, name),
  h('span', { class: 'control' }, segments(name, options, value, pick)))

const segments = (name, options, value, pick) => h('span', { class: 'segments' }, options.map(([key, label]) =>
  h('button', { 'aria-pressed': key === value, 'data-focus': `${name}:${key}`, onclick: () => pick(key) }, label)))

const checkbox = (label, checked, onchange, name = label) => h('label', { class: 'check' },
  h('input', { type: 'checkbox', checked, 'aria-label': name, 'data-focus': `check:${name}`, onchange: e => onchange(e.target.checked) }), label)

const iconButton = (label, onclick) => h('button', { class: 'icon-button', 'aria-label': label, title: label, onclick }, svg(ICON_PATHS.fjern))

/** Says under the field what it takes; an empty message clears it. The draft keeps the last value it took. */
function invalid(input, message) {
  const at = input.closest('.line')
  at.querySelector('.field-error')?.remove()
  input.setAttribute('aria-invalid', Boolean(message))
  if (message) at.append(h('span', { class: 'field-error', role: 'alert' }, message))
}

function number(name, target, key, [min, max], fallback) {
  return line(name, h('input', {
    type: 'number', min, max, value: target[key] ?? fallback,
    onchange: e => {
      const value = Number(e.target.value)
      const ok = Number.isInteger(value) && value >= min && value <= max
      invalid(e.target, ok ? '' : `Velg et tall fra ${min} til ${max}`)
      if (ok) { target[key] = value; change() }
    },
  }))
}

/** Rows that move by dragging the grip, or with the arrow keys on it; `row` gets the grip to place. */
function rows(items, row, apply) {
  const to = (i, j) => items[j] && (() => {
    apply(swap(items, i, j))
    focusOn(`grip:${j}`)
  })
  const list = h('ol', { class: 'list' }, items.map((item, i) => {
    const handle = grip('Flytt', to(i, i - 1), to(i, i + 1))
    handle.dataset.focus = `grip:${i}`
    return h('li', { 'data-index': i }, row(item, i, handle))
  }))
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

// Faner

function tabs() {
  const types = h('div', { id: 'setup-types', class: 'popup', role: 'menu', hidden: true }, MODULES.map(k => h('button', { role: 'menuitem', onclick: () => addTab(k) }, MODULE_NAMES[k])))
  const add = h('button', {
    class: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-controls': 'setup-types', 'data-focus': 'add',
    onclick: () => {
      if (!types.hidden) return closeTypes()
      types.hidden = false
      add.setAttribute('aria-expanded', 'true')
      types.scrollIntoView({ block: 'nearest' })
      types.firstChild.focus()
    },
  }, 'Legg til fane')
  return [
    draft.modules.length ? rows(draft.modules, tabRow, order => { draft.modules = order; change(true) }) : h('p', { class: 'empty' }, 'Ingen faner'),
    h('div', { class: 'after add-tab' }, add, types),
  ]
}

function closeTypes() {
  const types = $('setup-types')
  if (!types || types.hidden) return
  types.hidden = true
  document.querySelector('[aria-controls="setup-types"]').setAttribute('aria-expanded', 'false')
}

function addTab(module) {
  const name = unique(MODULE_NAMES[module], draft.modules.map(v => v.name.toLocaleLowerCase('nb')))
  const file = unique(name, draft.modules.map(v => v.file.toLocaleLowerCase('nb').replace(/\.md$/, '')))
  openTab = { name, module, file: `${file}.md`, options: [...DEFAULT_OPTIONS[module]], placeholder: '', fresh: true }
  draft.modules.push(openTab)
  change(true)
  emitTo('main', 'view', view(draft.modules.length - 1))
  const input = document.querySelector('.details input')
  input.focus()
  input.select()
}

function tabRow(v, i, handle) {
  const open = v === openTab
  const title = h('span', { class: 'title' }, v.name)
  return [
    h('div', { class: 'line tab-line' }, handle,
      h('button', {
        class: 'tab-toggle', 'aria-expanded': open, 'data-focus': `tab:${i}`,
        onclick: () => {
          openTab = open ? null : v
          render()
          if (!open) emitTo('main', 'view', view(i))
        },
      }, title, h('span', { class: 'kind' }, v.name === MODULE_NAMES[v.module] ? '' : MODULE_NAMES[v.module]), svg(ICON_PATHS.undermeny))),
    open && details(v, i, title),
  ]
}

function details(v, i, title) {
  const option = (key, on, again) => { v.options = OPTIONS[v.module].filter(x => (x === key ? on : v.options.includes(x))); change(again) }
  const file = h('input', {
    value: v.file, spellcheck: 'false',
    onchange: e => {
      const value = e.target.value.trim()
      const ok = contentName(value)
      invalid(e.target, ok ? '' : 'Skriv et filnavn som slutter på .md')
      if (ok) { v.file = value; delete v.fresh; change() }
    },
  })
  const name = h('input', {
    value: v.name,
    oninput: e => {
      const value = e.target.value.trim()
      invalid(e.target, value ? '' : 'Skriv et navn')
      if (!value) return
      v.name = value
      title.textContent = value
      // A new tab's file follows its name until the user names the file.
      const stem = value.replace(/[\\/:*?"<>|]/g, '').trim().replace(/^\.+/, '')
      if (v.fresh && stem && contentName(`${stem}.md`)) { v.file = `${stem}.md`; file.value = v.file }
      change()
    },
  })
  return h('div', { class: 'details' },
    line('Navn', name),
    SAME_FORMAT.includes(v.module) && choices('Vis som', SAME_FORMAT.map(k => [k, MODULE_NAMES[k]]), v.module, k => {
      v.module = k
      v.options = v.options.filter(o => OPTIONS[k].includes(o))
      change(true)
    }),
    choices('Sortering', [['file', 'Som i fila'], ['az', 'A–Å']], v.options.includes('a–å') ? 'az' : 'file', k => option('a–å', k === 'az', true)),
    (v.module !== 'kort' ? [] : [['columns', 'Kort i bredden'], ['rows', 'Kort i høyden']]).map(([prop, label]) => line(label, h('select', {
      // null, not undefined: the preview event is JSON, and «Automatisk» must reach the main window
      onchange: e => { v[prop] = Number(e.target.value) || null; change() },
    }, h('option', { value: '' }, 'Automatisk'), Array.from({ length: CARD_COUNT[1] - CARD_COUNT[0] + 1 }, (_, n) => n + CARD_COUNT[0])
      .map(n => h('option', { value: n, selected: v[prop] === n }, String(n)))))),
    h('div', { class: 'checks' }, OPTIONS[v.module].filter(o => o !== 'a–å').map(o => checkbox(OPTION_NAMES[o], v.options.includes(o), on => option(o, on, o === 'søk')))),
    v.options.includes('søk') && line('Tekst i søkefeltet', h('input', {
      value: v.placeholder, placeholder: t('søk'), oninput: e => { v.placeholder = e.target.value.trim(); change() },
    })),
    line('Fil', file),
    h('div', { class: 'line' }, h('button', { class: 'button', onclick: () => { draft.modules.splice(i, 1); openTab = null; change(true); focusOn('add') } }, 'Fjern fanen')))
}

// Meny

const textInput = (key, attrs = {}) => h('input', {
  value: draft.texts[key] === TEXTS[key] ? '' : draft.texts[key], placeholder: TEXTS[key], ...attrs,
  oninput: e => { draft.texts[key] = e.target.value || TEXTS[key]; change() },
})

function menu() {
  const apply = order => {
    menuRows = order
    draft.menu = menuRows.filter(r => r.on || r.key === '---').map(r => r.key)
    change(true)
  }
  const list = rows(menuRows, (r, i, handle) => {
    if (r.key === '---') {
      return h('div', { class: 'line menu-line' }, handle, h('span', { class: 'rule', role: 'img', 'aria-label': 'Skillelinje' }), iconButton('Fjern skillelinjen', () => apply(menuRows.filter((_, n) => n !== i))))
    }
    const renames = MENU_TEXTS.includes(r.key)
    const name = renames ? TEXTS[r.key] : 'Versjon'
    return h('div', { class: 'line menu-line' }, handle,
      checkbox(renames ? '' : name, r.on, on => { r.on = on; apply(menuRows) }, renames ? `Vis ${name}` : name),
      renames && textInput(r.key, { value: draft.texts[r.key], 'aria-label': `Navn på ${name}` }))
  }, apply)
  return [list, h('div', { class: 'after' }, h('button', { class: 'button', 'data-focus': 'add', onclick: () => apply([...menuRows, { key: '---', on: true }]) }, 'Legg til skillelinje'))]
}

// Utseende

function looks() {
  return [
    h('div', { class: 'list' },
      line('Navn på appen', textInput('navn', { value: draft.texts.navn })),
      font('Skrift', 'tekst'),
      font('Skrift på taster', 'taster'),
      number('Skriftstørrelse', draft.fonts, 'størrelse', FONT_SIZE, 14)),
    h('datalist', { id: 'setup-fonts' }, FONTS.map(f => h('option', { value: f }))),
    colors(),
    heading('Ikoner'),
    h('div', { class: 'grid' }, ICON_GROUPS.map(([group, names]) => [h('h3', {}, group), Object.entries(names).map(([key, name]) => iconCell(key, name))])),
  ]
}

function font(name, key) {
  return line(name, h('input', {
    value: draft.fonts[key] ?? '', list: 'setup-fonts', placeholder: 'IBM Plex Sans', spellcheck: 'false',
    oninput: e => {
      const value = e.target.value.trim()
      const ok = !value || FONT_PATTERN.test(value)
      invalid(e.target, ok ? '' : 'Bruk bare bokstaver, tall, mellomrom og bindestrek')
      if (!ok) return
      if (value) draft.fonts[key] = value
      else delete draft.fonts[key]
      change()
    },
  }))
}

/** A CSS colour as #rrggbb. */
function toHex(value) {
  const probe = h('span', { hidden: true })
  document.body.append(probe)
  probe.style.color = value
  const color = getComputedStyle(probe).color
  probe.remove()
  const numbers = color.match(/[\d.]+/g).slice(0, 3).map(Number)
  const rgb = color.startsWith('color(') ? numbers.map(n => n * 255) : numbers
  return `#${rgb.map(n => Math.round(n).toString(16).padStart(2, '0')).join('')}`
}

/** The stylesheet's own colour, and the setup's where it names one. */
const standard = (name, mode) => toHex(getComputedStyle(document.documentElement).getPropertyValue(`--${TOKENS[name]}-${mode}`).trim())
const hex = (name, mode) => (draft.colors[name] ? toHex(draft.colors[name][mode]) : standard(name, mode))

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i

function colors() {
  const mode = dark ? 'dark' : 'light'
  const own = () => COLORS.some(name => ['light', 'dark'].some(m => hex(name, m) !== standard(name, m)))
  const reset = h('div', { class: 'after', hidden: !own() }, h('button', { class: 'button', onclick: () => { draft.colors = {}; change(true); focusOn(`Modus:${mode}`) } }, 'Bruk standardfargene'))
  // A picker and its hex code: either one sets the colour and shows in the other.
  const cell = (name, label) => {
    const set = value => {
      draft.colors[name] = { light: hex(name, 'light'), dark: hex(name, 'dark'), [mode]: value }
      reset.hidden = !own()
      change()
    }
    const picker = h('input', {
      type: 'color', value: hex(name, mode), 'aria-label': label,
      oninput: e => { code.value = e.target.value; set(e.target.value) },
    })
    const code = h('input', {
      class: 'hex', value: picker.value, maxlength: 7, spellcheck: 'false', 'aria-label': `${label}, hex-kode`,
      oninput: e => {
        const match = e.target.value.trim().match(HEX)
        if (!match) return
        const digits = match[1].toLowerCase()
        picker.value = `#${digits.length === 3 ? [...digits].map(d => d + d).join('') : digits}`
        set(picker.value)
      },
      onchange: e => { e.target.value = picker.value },
    })
    return h('div', { class: 'cell' }, h('span', { class: 'name' }, label), h('span', { class: 'color' }, picker, code))
  }
  const pick = key => { dark = key === 'dark'; render(); emitTo('main', 'view', view()) }
  return [
    h('div', { class: 'heading-line', role: 'group', 'aria-label': 'Farger' }, heading('Farger'), segments('Modus', [['light', 'Lys'], ['dark', 'Mørk']], mode, pick)),
    h('div', { class: 'grid' }, COLOR_GROUPS.map(([group, names]) => [h('h3', {}, group), Object.entries(names).map(([name, label]) => cell(name, label))])),
    reset,
  ]
}

const iconType = name => (/\.svg$/i.test(name) ? 'image/svg+xml' : 'image/png')

/** The icon as the app shows it: its shape in the text colour, or an image in its own colours. */
function iconImage(key) {
  const set = draft.icons[key]
  const url = set && iconUrls[set.file]
  const image = key === 'logo' || key === 'app'
  if (!url) return image ? h('img', { src: 'icon.svg', alt: '' }) : svg(ICON_PATHS[key])
  if (image || set.color) return h('img', { src: url, alt: '' })
  const el = h('span', { class: 'icon', 'aria-hidden': 'true' })
  el.style.maskImage = `url("${url}")`
  el.style.webkitMaskImage = el.style.maskImage
  return el
}

async function addIcon(key, name, bytes) {
  if (!iconName(name, key)) {
    show([PNG_ONLY.includes(key) ? `${name}: Velg en .png-fil` : `${name}: Velg en .svg- eller .png-fil`])
    return
  }
  try {
    const file = await invoke('add_icon', { name, bytes: Array.from(new Uint8Array(bytes)) })
    iconUrls[file] = await new Promise(resolve => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.readAsDataURL(new Blob([new Uint8Array(bytes)], { type: iconType(file) }))
    })
    draft.icons[key] = { file, color: draft.icons[key]?.color ?? false }
    change(true)
  } catch (error) {
    show([String(error)])
  }
}

function iconCell(key, name) {
  const chooser = h('input', {
    type: 'file', hidden: true, accept: PNG_ONLY.includes(key) ? '.png' : '.svg,.png',
    onchange: async e => { const f = e.target.files[0]; if (f) addIcon(key, f.name, await f.arrayBuffer()) },
  })
  const set = draft.icons[key]
  return h('div', { class: key === 'menylinje' ? 'cell wide' : 'cell', 'data-drop': `icon:${key}` },
    iconImage(key),
    h('span', { class: 'name' }, name, set && h('span', { class: 'file' }, set.file)),
    set && key === 'menylinje' && checkbox('Behold fargene', set.color, on => { set.color = on; change(true) }),
    chooser,
    set && iconButton(`Bruk standardikonet for ${name}`, () => { delete draft.icons[key]; change(true); focusOn(`icon:${key}`) }),
    h('button', { class: 'link', 'aria-label': `Velg fil for ${name}`, 'data-focus': `icon:${key}`, onclick: () => chooser.click() }, 'Velg fil …'))
}

// Vindu

function windowPage() {
  return [
    h('div', { class: 'list' },
      choices('Vindustype', [['panel', 'Panel ved ikonet'], ['vindu', 'Vanlig vindu']], draft.window.type ?? 'panel', k => { draft.window.type = k; change(true) }),
      number('Bredde', draft.window, 'bredde', WINDOW.bredde, 420),
      number('Høyde', draft.window, 'høyde', WINDOW.høyde, 600)),
    heading('Denne maskinen'),
    h('div', { class: 'list', id: 'setup-device' }, hotkeyLine()),
  ]
}

// This device: the hotkey takes effect at once, through the main window, and never reaches `Oppsett.md`.

function hotkeyLine() {
  if (!device) return []
  return h('div', { class: 'line', role: 'group', 'aria-label': 'Hurtigåpner' },
    h('span', { class: 'name' }, 'Hurtigåpner'),
    h('span', { class: 'control' },
      recording ? h('span', { role: 'status' }, 'Trykk ny hurtigtast …') : device.hotkey ? h('kbd', {}, device.hotkey) : h('span', {}, 'Ingen'),
      !recording && device.hotkey && iconButton('Fjern hurtigåpneren', () => { sendHotkey(''); focusOn('hotkey') }),
      h('button', { class: 'button', 'data-focus': 'hotkey', onclick: () => { recording = !recording; renderDevice() } }, recording ? t('avbryt') : 'Endre')))
}

function renderDevice() {
  const focused = document.activeElement?.dataset.focus
  $('setup-device')?.replaceChildren(...[hotkeyLine()].flat())
  if (focused) focusOn(focused)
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

// Tekster

function texts() {
  const list = h('div', {})
  const fillList = () => {
    const query = textQuery.trim().toLocaleLowerCase('nb')
    const found = TEXT_GROUPS.map(([group, names]) => [group, Object.entries(names).filter(([key, name]) =>
      [group, name, TEXTS[key], draft.texts[key]].some(text => text.toLocaleLowerCase('nb').includes(query)))]).filter(([, names]) => names.length)
    list.replaceChildren(...(found.length ? found.flatMap(([group, names]) => [heading(group), h('div', { class: 'list' }, names.map(([key, name]) => {
      const row = line(name, textInput(key))
      row.classList.toggle('long', TEXTS[key].length > 32)
      return row
    }))]) : [h('p', { class: 'empty' }, `Ingen treff på «${textQuery.trim()}»`)]))
  }
  fillList()
  return [
    h('div', { class: 'search' }, svg(ICON_PATHS.søk), h('input', {
      value: textQuery, placeholder: 'Søk i tekstene', 'aria-label': 'Søk i tekstene', oninput: e => { textQuery = e.target.value; fillList() },
    })),
    list,
  ]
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

document.addEventListener('click', e => { if (!e.target.closest('.add-tab')) closeTypes() })

document.addEventListener('keydown', e => {
  if (recording) return recordHotkey(e)
  const types = $('setup-types')
  if (types && !types.hidden) {
    const next = { ArrowDown: 'nextSibling', ArrowUp: 'previousSibling' }[e.key]
    if (next) { e.preventDefault(); document.activeElement[next]?.focus(); return }
    if (e.key === 'Escape') { e.preventDefault(); closeTypes(); focusOn('add'); return }
  }
  if (mod(e) && e.key.toLowerCase() === 's') { e.preventDefault(); if (dirty) save() }
  else if (mod(e) && e.key.toLowerCase() === 'w') { e.preventDefault(); close() }
  else if (e.key === 'Escape' && !e.target.closest('input, select')) {
    e.preventDefault()
    if (asking) { stay(); renderFoot() }
    else close()
  }
})

document.addEventListener('contextmenu', e => {
  if (!e.target.closest('input, textarea')) e.preventDefault()
})

win.onCloseRequested(e => {
  if (!dirty) return
  e.preventDefault()
  close()
})

// The main window's warnings for the draft: contrast and icons it could not read.
win.listen('problems', e => show(e.payload))
win.listen('device', ({ payload }) => {
  device = payload
  if (payload.error) show([payload.error])
  renderDevice()
})
win.listen('icons', ({ payload }) => {
  iconUrls = { ...iconUrls, ...payload }
  for (const key of Object.keys(draft.icons)) document.querySelector(`[data-drop="icon:${CSS.escape(key)}"]`)?.firstChild.replaceWith(iconImage(key))
})
// `Oppsett.md` changed in an editor: shown here too, unless this window holds changes of its own or wrote it.
listen('files-changed', async () => { if (!dirty && await invoke('read_setup') !== original) start() })
window.__TAURI__.webview.getCurrentWebview().onDragDropEvent(event => dropped(event.payload))

start()
