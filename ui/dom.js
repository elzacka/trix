// The DOM helpers both windows share.

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag)
  for (const [key, value] of Object.entries(attrs)) {
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value)
    else if (key.startsWith('aria-')) el.setAttribute(key, String(value))
    else if (value !== false && value != null) el.setAttribute(key, value === true ? '' : value)
  }
  el.append(...children.flat(Infinity).filter(c => c != null && c !== false && c !== ''))
  return el
}

/** A built-in Tabler icon from its paths. */
export function svg(paths) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  el.setAttribute('viewBox', '0 0 24 24')
  el.setAttribute('aria-hidden', 'true')
  el.innerHTML = paths.map(d => `<path d="${d}"/>`).join('')
  return el
}

const GRIP = ['M8 5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0', 'M8 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0', 'M8 19a1 1 0 1 0 2 0a1 1 0 1 0 -2 0',
  'M14 5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0', 'M14 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0', 'M14 19a1 1 0 1 0 2 0a1 1 0 1 0 -2 0']

/** A grip's drag from its pointerdown: `move` on each move, `end` when let go. On the window, since pointer capture on the grip lost the moves in the app. */
export function drag(dragged, move, end) {
  dragged.classList.add('dragging')
  const stop = () => {
    removeEventListener('pointermove', move)
    removeEventListener('pointerup', stop)
    removeEventListener('pointercancel', stop)
    dragged.classList.remove('dragging')
    end()
  }
  addEventListener('pointermove', move)
  addEventListener('pointerup', stop)
  addEventListener('pointercancel', stop)
}

/** The grip of a row that moves: dragged by the pointer, or moved with the arrow keys; `up`, `down` null at an end. */
export const grip = (label, up, down) => h('button', {
  type: 'button', class: 'handle', 'aria-label': label, 'aria-keyshortcuts': 'ArrowUp ArrowDown',
  onkeydown: e => {
    const keys = { ArrowUp: up, ArrowDown: down }
    if (!(e.key in keys) || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    e.preventDefault()
    keys[e.key]?.()
  },
}, svg(GRIP))
