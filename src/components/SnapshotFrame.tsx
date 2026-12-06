import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface Props {
  /** Width of the simulated screen, in CSS pixels. */
  width: number
  title: string
  children: ReactNode
}

const BLANK = '<!DOCTYPE html><html><head></head><body></body></html>'

/** Keep the frame's theme and older-browser classes in step with the page. */
function syncRoot(doc: Document) {
  const from = document.documentElement
  const to = doc.documentElement
  for (const name of ['data-theme', 'class', 'lang']) {
    const value = from.getAttribute(name)
    if (value === null) to.removeAttribute(name)
    else to.setAttribute(name, value)
  }
}

/**
 * Renders its children in an iframe of the given width, so media queries see a real screen of
 * that size (a picture "for mobile" lays out like the phone layout even on a desktop). The frame
 * is scaled down to fit the space it's in, and ignores the pointer: it's a preview.
 */
export function SnapshotFrame({ width, title, children }: Props) {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const [doc, setDoc] = useState<Document | null>(null)
  const [height, setHeight] = useState(0)
  const [available, setAvailable] = useState(width)

  const onLoad = () => {
    const d = frameRef.current?.contentDocument
    if (!d) return
    // The app's styles: <style> tags in development, a <link> in the build.
    document.head.querySelectorAll('style, link[rel="stylesheet"]').forEach((node) => {
      const copy = d.importNode(node, true) as HTMLElement
      // Absolute, in case the frame resolves relative URLs differently.
      if (node instanceof HTMLLinkElement) copy.setAttribute('href', node.href)
      d.head.appendChild(copy)
    })
    syncRoot(d)
    setDoc(d)
  }

  useEffect(() => {
    if (!doc) return
    const observer = new MutationObserver(() => syncRoot(doc))
    observer.observe(document.documentElement, { attributes: true })
    // The frame's own ResizeObserver, for an element in the frame's document.
    const FrameObserver = (doc.defaultView as unknown as typeof globalThis).ResizeObserver
    const resize = new FrameObserver(() => setHeight(doc.body.scrollHeight))
    resize.observe(doc.body)
    return () => {
      observer.disconnect()
      resize.disconnect()
    }
  }, [doc])

  useLayoutEffect(() => {
    const el = boxRef.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => setAvailable(entry.contentRect.width))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // The frame's 1px border sits outside its width.
  const scale = Math.min(1, (available - 2) / width)

  return (
    <div ref={boxRef} className="snapshot-preview">
      <div style={{ height: (height + 2) * scale, overflow: 'hidden' }}>
        <iframe
          ref={frameRef}
          title={title}
          srcDoc={BLANK}
          onLoad={onLoad}
          tabIndex={-1}
          style={{
            width,
            height: Math.max(height, 1),
            transform: `scale(${scale})`,
            transformOrigin: '0 0',
          }}
        />
      </div>
      {doc && createPortal(children, doc.body)}
    </div>
  )
}
