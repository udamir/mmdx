import { describe, expect, it } from 'vitest';
import { formatsAt, hasMarkup, linkAt, setLink, toggleFormat, type TextFormat } from '../../src/editor/ops/format.js';
import { parseInline } from '../../src/core/text/rich.js';
// the editor code of the types with rich labels loads the media kit (the parser the formats are read with)
import '../../src/core/shapes/extended.js';

/** Toggles `f` on the part of `v` between `[` and `]` (none: the whole text); the result with its range bracketed. */
const tog = (v: string, f: TextFormat): string => {
  const a = v.indexOf('['), b = v.indexOf(']');
  const plain = v.replace(/[[\]]/g, '');
  const r = a < 0 ? toggleFormat(plain, 0, 0, f) : toggleFormat(plain, a, b - 1, f);
  return r.text.slice(0, r.a) + '[' + r.text.slice(r.a, r.b) + ']' + r.text.slice(r.b);
};

describe('text formats in a markdown string', () => {
  it('wraps the selected words, keeping the spaces at its ends outside the marks', () => {
    expect(tog('a [b c ]d', 'b')).toBe('a **[b c]** d');
    expect(tog('a [b] c', 'i')).toBe('a *[b]* c');
    expect(tog('a [b] c', 'u')).toBe('a <u>[b]</u> c');
    expect(tog('a [b] c', 's')).toBe('a <s>[b]</s> c');
  });

  it('the whole text when nothing is selected', () => {
    expect(tog('API Gateway', 'b')).toBe('**[API Gateway]**');
    expect(tog(' x ', 'u')).toBe(' <u>[x]</u> ');
  });

  it('takes a format off again, whether the marks are inside or outside the selection', () => {
    expect(tog('a [**b**] c', 'b')).toBe('a [b] c');
    expect(tog('a [b] c', 'b')).toBe('a **[b]** c');
    expect(tog('a **[b]** c', 'b')).toBe('a [b] c');
    expect(tog('a <u>[b]</u> c', 'u')).toBe('a [b] c');
    expect(tog('a [<s>b</s>] c', 's')).toBe('a [b] c');
    expect(tog('**API**', 'b')).toBe('[API]');
  });

  it('bold and italic share the stars: one comes off, the other stays', () => {
    // marks the selection held stay in it
    expect(tog('[***a***]', 'b')).toBe('[*a*]');
    expect(tog('[***a***]', 'i')).toBe('[**a**]');
    expect(tog('***[a]***', 'b')).toBe('*[a]*');
    expect(tog('**[a]**', 'i')).toBe('***[a]***');
    expect(tog('*[a]*', 'b')).toBe('***[a]***');
  });

  it('a tag is found inside the stars and outside them', () => {
    expect(tog('[**<u>a</u>**]', 'u')).toBe('[**a**]');
    expect(tog('<u>**[a]**</u>', 'u')).toBe('**[a]**');
  });

  it('marks are found through other marks around the same words', () => {
    expect(formatsAt('*<u>Web</u>*', 4, 7)).toEqual({ b: false, i: true, u: true, s: false });
    expect(formatsAt('*<u>**Web**</u>*', 0, 0)).toEqual({ b: true, i: true, u: true, s: false });
    expect(tog('*<u>**[Web]**</u>*', 'b')).toBe('*<u>[Web]</u>*');
    expect(tog('*<u>**[Web]**</u>*', 'i')).toBe('<u>**[Web]**</u>');
    expect(tog('[*<u>**Web**</u>*]', 'u')).toBe('[***Web***]');
    expect(tog('a <del>[b]</del>', 's')).toBe('a [b]');
  });

  it('reports the formats of a range, and the result reads back as those styles', () => {
    expect(formatsAt('***a***', 0, 0)).toEqual({ b: true, i: true, u: false, s: false });
    expect(formatsAt('x **a** y', 4, 5)).toEqual({ b: true, i: false, u: false, s: false });
    expect(formatsAt('**a**', 0, 0)).toEqual({ b: true, i: false, u: false, s: false });
    const v = toggleFormat(toggleFormat('a b', 2, 3, 'u').text, 0, 0, 'b').text;
    expect(v).toBe('**a <u>b</u>**');
    expect(parseInline(v, { markdown: true })).toEqual([{ text: 'a ', mark: null, bold: true }, { text: 'b', mark: null, bold: true, underline: true }]);
  });

  it('turning a format on takes it off the words inside first: a label with a bold word becomes bold as a whole', () => {
    expect(tog('x **a** y', 'b')).toBe('**[x a y]**');
    expect(tog('x ***a*** y', 'b')).toBe('**[x *a* y]**');
    expect(tog('[x <u>a</u> y]', 'u')).toBe('<u>[x a y]</u>');
    expect(tog('**a** <u>b</u>', 'u')).toBe('<u>[**a** b]</u>');
  });

  it('words inside a longer span split it', () => {
    expect(tog('**API [Gateway]**', 'b')).toBe('**API** [Gateway]');
    expect(tog('**[API] Gateway**', 'b')).toBe('[API] **Gateway**');
    expect(tog('<u>a [b] c</u>', 'u')).toBe('<u>a</u> [b] <u>c</u>');
    expect(tog('***API [Gateway]***', 'b')).toBe('***API** [Gateway]*');
    expect(formatsAt('***API** Gateway*', 9, 16)).toEqual({ b: false, i: true, u: false, s: false });
    expect(formatsAt('***API** Gateway*', 3, 6)).toEqual({ b: true, i: true, u: false, s: false });
  });

  it('hasMarkup: emphasis and the underline / strike tags', () => {
    expect(hasMarkup('plain')).toBe(false);
    expect(hasMarkup('a <u>b</u>')).toBe(true);
    expect(hasMarkup('**a**')).toBe(true);
  });
});

/** Links (or unlinks: null) the part of `v` between `[` and `]` (a caret: `|`; none: the whole text); the result with its range bracketed. */
const lnk = (v: string, href: string | null): string => {
  const c = v.indexOf('|'), a = v.indexOf('['), b = v.indexOf(']');
  const plain = v.replace(/[[\]|]/g, '');
  const r = c >= 0 ? setLink(plain, c, c, href) : a < 0 ? setLink(plain, 0, 0, href) : setLink(plain, a, b - 1, href);
  return r.text.slice(0, r.a) + '[' + r.text.slice(r.a, r.b) + ']' + r.text.slice(r.b);
};

describe('links on a range', () => {
  it('wraps the selected words (or the whole text) in an <a>, its target in single quotes', () => {
    expect(lnk('see [the docs ]now', 'https://a.io/x')).toBe("see <a href='https://a.io/x'>[the docs]</a> now");
    expect(lnk('all of it', 'https://a.io')).toBe("<a href='https://a.io'>[all of it]</a>");
    // quotes, angle brackets and spaces in the target cannot end the tag or the label
    expect(lnk("[x]", "https://a.io/?q='a b'\"<>")).toBe("<a href='https://a.io/?q=%27a%20b%27%22%3C%3E'>[x]</a>");
  });

  it('a caret or words inside a link change that link; null takes its marks off', () => {
    const v = "a <a href='https://old.io'>linked words</a> b";
    expect(linkAt(v, 30, 30)).toBe('https://old.io');
    expect(linkAt(v, 0, 1)).toBeNull();
    expect(lnk("a <a href='https://old.io'>lin|ked words</a> b", 'https://new.io')).toBe("a <a href='https://new.io'>[linked words]</a> b");
    expect(lnk("a <a href='https://old.io'>linked [words]</a> b", null)).toBe('a [linked words] b');
    // a markdown link keeps its form
    expect(setLink('x [ab](https://old.io) y', 4, 4, 'https://new.io')).toEqual({ text: 'x [ab](https://new.io) y', a: 3, b: 5 });
    expect(setLink('x [ab](https://old.io) y', 3, 5, null)).toEqual({ text: 'x ab y', a: 2, b: 4 });
  });

  it('a range across links: their marks come off and the words get one new link', () => {
    expect(lnk("[<a href='https://a.io'>a</a> b ]c", 'https://n.io')).toBe("<a href='https://n.io'>[a b]</a> c");
    expect(lnk("[<a href='https://a.io'>a</a> b] c", null)).toBe('[a b] c');
    // the label reads the link back
    expect(parseInline(lnk('x [y]', 'https://n.io').replace(/[[\]]/g, ''), { links: (u) => u as never }).map((r) => [r.text, r.href])).toEqual([['x ', undefined], ['y', 'https://n.io']]);
  });
});
