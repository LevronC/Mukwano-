import { describe, expect, it } from 'vitest'
import html from '../../index.html?raw'

/** Social/SEO tags in index.html must point at the live deployment and at an image Vite ships. */
const SITE = 'https://mukwano-web.vercel.app'
const publicFiles = Object.keys(import.meta.glob('../../public/*')).map((p) => p.replace('../../public', ''))
const doc = new DOMParser().parseFromString(html, 'text/html')

function meta(selector: string): string | null {
  return doc.querySelector(selector)?.getAttribute('content') ?? null
}

describe('index.html meta tags', () => {
  it('og:url and canonical point at the live demo domain', () => {
    expect(meta('meta[property="og:url"]')).toBe(`${SITE}/`)
    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${SITE}/`)
  })

  it('og:image and twitter:image are absolute URLs to a file in public/', () => {
    const og = meta('meta[property="og:image"]')
    expect(og).toBe(`${SITE}/og-image.png`)
    expect(meta('meta[name="twitter:image"]')).toBe(og)

    expect(publicFiles).toContain(new URL(og!).pathname)
  })

  it('no longer references the unresolvable mukwano.app domain in URLs', () => {
    expect(html).not.toMatch(/https?:\/\/mukwano\.app/)
  })
})
