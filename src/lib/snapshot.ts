// Turns a rendered part of the page into a PNG, entirely in the browser: the element is copied
// with its computed styles inlined, wrapped in an SVG <foreignObject>, drawn onto a canvas and
// exported. No library: the app controls what it captures (no web fonts, no images except the
// icon sprite), which keeps this small.
import spriteUrl from '../assets/stat-icons.svg?url&no-inline'

const SVG_NS = 'http://www.w3.org/2000/svg'
/** Most browsers refuse canvases much larger than this (Safari: 16.7 million pixels). */
const MAX_PIXELS = 16_000_000

type Styles = Map<string, string>

function stylesOf(el: Element, win: Window): Styles {
  const cs = win.getComputedStyle(el)
  const map: Styles = new Map()
  for (let i = 0; i < cs.length; i++) {
    const name = cs[i]
    map.set(name, cs.getPropertyValue(name))
  }
  return map
}

/** A page without stylesheets, to learn each element's default (user agent) styles. */
async function openBlankFrame(): Promise<HTMLIFrameElement> {
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.tabIndex = -1
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:100px;height:100px;border:0'
  const loaded = new Promise((resolve) => frame.addEventListener('load', resolve, { once: true }))
  frame.srcdoc = '<!DOCTYPE html><html><head></head><body><svg></svg></body></html>'
  document.body.appendChild(frame)
  await loaded
  return frame
}

function defaultsFor(el: Element, blank: Document, cache: Map<string, Styles>): Styles {
  const isSvg = el.namespaceURI === SVG_NS
  const key = `${isSvg ? 'svg:' : ''}${el.localName}`
  let styles = cache.get(key)
  if (!styles) {
    const probe = isSvg
      ? blank.createElementNS(SVG_NS, el.localName)
      : blank.createElement(el.localName)
    const parent = isSvg && el.localName !== 'svg' ? blank.querySelector('svg') : blank.body
    parent?.appendChild(probe)
    styles = stylesOf(probe, blank.defaultView ?? window)
    probe.remove()
    cache.set(key, styles)
  }
  return styles
}

interface Pair {
  original: Element
  copy: Element
}

/**
 * Deep copy with every style that the default styles or inheritance wouldn't already give
 * written inline, so the copy looks the same with no stylesheet at all.
 */
function copyWithStyles(
  root: Element,
  win: Window,
  blank: Document,
): { copy: Element; pairs: Pair[] } {
  const cache = new Map<string, Styles>()
  const pairs: Pair[] = []

  const visit = (original: Element, parentStyles: Styles | null): Element | null => {
    const styles = stylesOf(original, win)
    if (styles.get('display') === 'none') return null
    const copy = original.cloneNode(false) as Element
    const defaults = defaultsFor(original, blank, cache)
    const declarations: string[] = []
    styles.forEach((value, name) => {
      // Skip a value only when the copy gets it anyway: it's the default, and inheriting from
      // the parent can't change it.
      if (value === defaults.get(name) && (!parentStyles || value === parentStyles.get(name))) {
        return
      }
      declarations.push(`${name}:${value}`)
    })
    copy.setAttribute('style', declarations.join(';'))
    pairs.push({ original, copy })
    original.childNodes.forEach((child) => {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const childCopy = visit(child as Element, styles)
        if (childCopy) copy.appendChild(childCopy)
      } else if (child.nodeType === Node.TEXT_NODE) {
        copy.appendChild(child.cloneNode(false))
      }
    })
    return copy
  }

  const copy = visit(root, null)
  if (!copy) throw new Error('Nothing to capture.')
  return { copy, pairs }
}

/**
 * A copy has no scroll position, so scrolled boxes (the heatmap and timeline open scrolled to
 * the most recent end) would show their start. Shift their content instead, and move sticky
 * elements (the timeline's axis and titles) to where they're stuck on screen.
 */
function freezeScrolling(pairs: Pair[], win: Window): void {
  for (const { original, copy } of pairs) {
    const cs = win.getComputedStyle(original)
    const scrolls = /auto|scroll/.test(cs.overflowX + cs.overflowY)
    if (!scrolls) continue
    const el = copy as HTMLElement
    // A box that can scroll would draw scrollbars in the picture.
    el.style.overflow = 'hidden'
    const left = original.scrollLeft
    const top = original.scrollTop
    if (!left && !top) continue
    for (const child of Array.from(el.children) as HTMLElement[]) {
      child.style.transform = `translate(${-left}px, ${-top}px) ${child.style.transform}`
    }
    for (const sticky of pairs) {
      if (!original.contains(sticky.original) || sticky.original === original) continue
      if (win.getComputedStyle(sticky.original).position !== 'sticky') continue
      const target = sticky.original as HTMLElement
      const stuck = target.getBoundingClientRect()
      const previous = target.style.position
      target.style.position = 'relative'
      const unstuck = target.getBoundingClientRect()
      target.style.position = previous
      const copyEl = sticky.copy as HTMLElement
      copyEl.style.position = 'relative'
      copyEl.style.transform = `translate(${stuck.left - unstuck.left}px, ${stuck.top - unstuck.top}px)`
    }
  }
}

let spriteRequest: Promise<Document> | null = null

function loadSprite(): Promise<Document> {
  spriteRequest ??= fetch(spriteUrl)
    .then((r) => r.text())
    .then((text) => new DOMParser().parseFromString(text, 'image/svg+xml'))
  return spriteRequest
}

/** An image can't load the external icon sprite, so put each icon's shapes in place. */
function inlineIcons(copy: Element, sprite: Document): void {
  copy.querySelectorAll('use').forEach((use) => {
    const href = use.getAttribute('href') ?? ''
    const id = href.slice(href.indexOf('#') + 1)
    const symbol = Array.from(sprite.querySelectorAll('symbol')).find((s) => s.id === id)
    if (!symbol) return
    const svg = use.ownerDocument.createElementNS(SVG_NS, 'svg')
    for (const attr of Array.from(symbol.attributes)) {
      if (attr.name !== 'id') svg.setAttribute(attr.name, attr.value)
    }
    svg.setAttribute('width', '100%')
    svg.setAttribute('height', '100%')
    symbol.childNodes.forEach((node) => svg.appendChild(use.ownerDocument.importNode(node, true)))
    use.replaceWith(svg)
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('The picture could not be drawn.'))
    img.src = src
  })
}

/** Renders the element as a PNG at `scale` × its CSS size (less if the canvas would be too big). */
export async function elementToPng(root: HTMLElement, scale = 2): Promise<Blob> {
  const win = root.ownerDocument.defaultView ?? window
  const width = Math.ceil(root.offsetWidth)
  const height = Math.ceil(root.offsetHeight)
  const [sprite, blankFrame] = await Promise.all([loadSprite(), openBlankFrame()])
  let svg: string
  try {
    const { copy, pairs } = copyWithStyles(root, win, blankFrame.contentDocument as Document)
    freezeScrolling(pairs, win)
    inlineIcons(copy, sprite)
    ;(copy as HTMLElement).style.margin = '0'
    const xml = new XMLSerializer().serializeToString(copy)
    svg =
      `<svg xmlns="${SVG_NS}" width="${width}" height="${height}">` +
      `<foreignObject x="0" y="0" width="100%" height="100%">${xml}</foreignObject></svg>`
  } finally {
    blankFrame.remove()
  }

  const image = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`)
  const pixelScale = Math.min(scale, Math.sqrt(MAX_PIXELS / (width * height)))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * pixelScale)
  canvas.height = Math.round(height * pixelScale)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('This browser cannot draw the picture.')
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be saved.'))),
      'image/png',
    ),
  )
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Some browsers start the download after click() returns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
