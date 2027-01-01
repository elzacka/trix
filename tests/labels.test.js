import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MODULES, OPTIONS, COLORS, ICONS, MENU, TEXTS } from '../ui/parse.js'
import { MODULE_NAMES, OPTION_NAMES, COLOR_GROUPS, ICON_GROUPS, MENU_TEXTS, TEXT_GROUPS } from '../ui/labels.js'
import { ICON_PATHS } from '../ui/icons.js'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const keys = groups => groups.flatMap(([, names]) => Object.keys(names))
const same = (actual, expected) => assert.deepEqual([...actual].sort(), [...expected].sort())

test('«Tilpass» names every module, option, colour, icon and text, each once', () => {
  same(Object.keys(MODULE_NAMES), MODULES)
  same(Object.keys(OPTION_NAMES), new Set(Object.values(OPTIONS).flat().filter(o => o !== 'a–å')))
  same(keys(COLOR_GROUPS), COLORS)
  same(keys(ICON_GROUPS), ICONS)
  same([...keys(TEXT_GROUPS), ...MENU_TEXTS, 'navn'], Object.keys(TEXTS))
  assert.ok(MENU_TEXTS.every(key => MENU.includes(key)))
})

test('every icon but the images has paths, the tray icon as its file, and the page names only those', () => {
  same(Object.keys(ICON_PATHS), ICONS.filter(key => key !== 'logo' && key !== 'app'))
  assert.deepEqual([...read('../assets/tray.svg').matchAll(/<path d="([^"]+)"/g)].map(m => m[1]), ICON_PATHS.menylinje)
  for (const [, key] of read('../ui/index.html').matchAll(/data-icon="([^"]+)"/g)) assert.ok(ICON_PATHS[key], key)
})
