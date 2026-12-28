import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import MuseumText from './MuseumText'

const html = (text: string) => renderToStaticMarkup(<MuseumText text={text} />)

test.each([
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  '**<img src=x onerror=alert(1)>**',
  '*<svg onload=alert(1)>*',
  '<br onclick=alert(1)>',
  '<blockquote onclick=alert(1)>',
  '<scr<br>ipt>alert(1)</script>',
  '&lt;script&gt;alert(1)&lt;/script&gt;',
])('shows %s as text', (text) => {
  expect(html(text).replace(/<\/?(p|strong|em)>/g, '')).not.toMatch(/[<>]/)
})

test('formats bold, italic and paragraphs', () => {
  expect(html('**Bold** and *italic*\n\nNext')).toBe('<p><strong>Bold</strong> and <em>italic</em></p><p>Next</p>')
  expect(html('***Both***')).toBe('<p><em><strong>Both</strong></em></p>')
})

test('turns the HTML breaks found in the data into breaks', () => {
  expect(html('One<br><br/>Two')).toBe('<p>One</p><p>Two</p>')
  expect(html('One<blockquote>Two</blockquote>')).toBe('<p>One</p><p>Two</p>')
  expect(html('One&nbsp;two')).toBe('<p>One\u00a0two</p>')
})

test('leaves unmatched stars alone', () => {
  expect(html('2 * 3 and **open')).not.toContain('<strong>')
})
