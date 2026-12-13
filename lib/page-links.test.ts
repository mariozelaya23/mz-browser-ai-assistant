/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest';
import { collectPageLinks, MAX_LINK_TEXT_CHARS } from './page-links';

function render(html: string): void {
  document.body.innerHTML = html;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('collectPageLinks', () => {
  it('collects http(s) links with normalized visible text', () => {
    render(`
      <a href="https://example.com/listing/1">  Casa   Miralvalle </a>
      <a href="https://example.com/listing/2"><span>Jardines de San Marcos</span></a>
    `);
    expect(collectPageLinks(document)).toEqual([
      { text: 'Casa Miralvalle', url: 'https://example.com/listing/1' },
      { text: 'Jardines de San Marcos', url: 'https://example.com/listing/2' },
    ]);
  });

  it('skips non-http(s) schemes, anchors without text, and duplicate URLs', () => {
    render(`
      <a href="javascript:alert(1)">Do not click</a>
      <a href="mailto:hello@example.com">Email</a>
      <a href="https://example.com/listing/1">First</a>
      <a href="https://example.com/listing/1">Duplicate</a>
      <a href="https://example.com/empty"></a>
    `);
    expect(collectPageLinks(document)).toEqual([
      { text: 'First', url: 'https://example.com/listing/1' },
    ]);
  });

  it('caps long link text and the number of links', () => {
    render(
      Array.from(
        { length: 5 },
        (_, index) =>
          `<a href="https://example.com/${index}">${'x'.repeat(MAX_LINK_TEXT_CHARS + 20)}</a>`,
      ).join(''),
    );
    const links = collectPageLinks(document, 3);
    expect(links).toHaveLength(3);
    expect(links[0]?.text).toHaveLength(MAX_LINK_TEXT_CHARS);
  });
});
