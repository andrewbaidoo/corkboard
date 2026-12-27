"""Draws the four game names and writes them into index.html, between <!--name ID--> and <!--/name-->.

Each name is set in Special Gothic Condensed One and has its game built into the letters: the double o in Hoodwink is a
pair of eyes with one shut, the o in Knot is a trefoil knot, a thread runs in and out of the holes in Thread the Needle,
and Running Stitch is sewn along the middle of every stroke. site/names.js moves them.

Letters are 100 units high to the em, with y going down from the baseline. Colours come from the page:
currentColor for the letters, --under for whatever is behind them, --hi for stitches and the shut eye.

Needs fonttools, brotli and uharfbuzz. Usage: python3 tools/make_names.py index.html
"""
import math, os, re, sys, tempfile
import uharfbuzz as hb
from fontTools.pens.areaPen import AreaPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import DecomposingRecordingPen, RecordingPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONT = os.path.join(HERE, '..', 'fonts', 'special-gothic-condensed-latin.woff2')
EM, TOP, LOW = 100, 74, 5   # the box every word sits in: this far above and below the baseline

font = TTFont(FONT)
font.flavor = None
with tempfile.NamedTemporaryFile(suffix='.ttf', delete=False) as t:
    font.save(t.name)
shaper = hb.Font(hb.Face(hb.Blob.from_file_path(t.name)))
os.unlink(t.name)
glyphs, upm = font.getGlyphSet(), font['head'].unitsPerEm

n = lambda v: ('%.1f' % v).rstrip('0').rstrip('.').replace('-0.', '-.').lstrip('0') if abs(v) < 1 and v else ('%.1f' % v).rstrip('0').rstrip('.')
num = lambda v: '0' if abs(v) < .05 else n(v)


def draw(ops, move):
    pen = SVGPathPen(None, ntos=num)
    r = RecordingPen()
    r.value = ops
    r.replay(TransformPen(pen, move))
    return pen.getCommands()


def word(text):
    """The letters of a word: outline, box and holes of each, and how wide the word is."""
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(shaper, buf, {'kern': True, 'liga': False})
    s, x, out = EM / upm, 0, []
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        rec = DecomposingRecordingPen(glyphs)
        glyphs[font.getGlyphName(info.codepoint)].draw(rec)
        move = (s, 0, 0, -s, x * s, 0)
        parts = []
        for op in rec.value:
            if op[0] == 'moveTo':
                parts.append([])
            parts[-1].append(op)
        shapes = []
        for ops in parts:
            r, area, box = RecordingPen(), AreaPen(), BoundsPen(None)
            r.value = ops
            r.replay(TransformPen(area, move))
            r.replay(TransformPen(box, move))
            shapes.append({'area': area.value, 'box': box.bounds, 'd': draw(ops, move)})
        if shapes:
            big = max(shapes, key=lambda q: abs(q['area']))
            out.append({'ch': text[info.cluster], 'x': x * s, 'box': big['box'], 'outer': big['d'], 'd': draw(rec.value, move),
                        'holes': [q['box'] for q in shapes if q['area'] * big['area'] < 0]})
        x += pos.x_advance
    return out, x * s


def smooth(pts, closed=False, before=None, after=None):
    """A curve through the points (Catmull-Rom, as cubics). before and after are where it comes from and goes to."""
    m, d = len(pts), f'M{num(pts[0][0])} {num(pts[0][1])}'
    for i in range(m if closed else m - 1):
        p0 = pts[(i - 1) % m] if closed or i else before or pts[i]
        p1, p2 = pts[i], pts[(i + 1) % m]
        p3 = pts[(i + 2) % m] if closed or i + 2 < m else after or p2
        c = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, *p2)
        d += 'C' + ' '.join(num(v) for v in c)
    return d + ('Z' if closed else '')


def svg(width, body, cls=''):
    return f'<svg{f" class={chr(34)}{cls}{chr(34)}" if cls else ""} viewBox="0 {-TOP} {num(width)} {TOP + LOW}" aria-hidden="true" focusable="false">{body}</svg>'


def hoodwink():
    out, k = '', 0
    letters, _ = word('Hoodwink')
    for g in letters:
        if g['ch'] != 'o':
            out += f'<path d="{g["d"]}"/>'
            continue
        k += 1
        x0, y0, x1, y1 = g['box']
        cx, cy, w, h = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0
        rx, ry = w * .335, h * .375
        out += (f'<path d="{g["outer"]}"/><g class="eye e{k}"><g class="open"><ellipse class="white" cx="{num(cx)}" cy="{num(cy)}" rx="{num(rx)}" ry="{num(ry)}"/>'
                f'<circle class="pupil" cx="{num(cx)}" cy="{num(cy)}" r="{num(rx * .62)}"/></g>'
                f'<path class="shut" d="M{num(cx - w * .3)} {num(cy - h * .03)}Q{num(cx)} {num(cy + h * .19)} {num(cx + w * .3)} {num(cy - h * .03)}"/></g>')
    return svg(letters[-1]['box'][2], out)


def knot():
    letters, _ = word('Knot')
    k, nn, o, t = letters
    y0, y1 = o['box'][1], o['box'][3]
    r, rope = (y1 - y0) * .675, 8.6
    left = nn['box'][2] + 2.6
    cx, cy = left + r * .97, (y0 + y1) / 2
    N, wave = 720, .45
    R = (r - rope / 2) / (1 + wave)

    def P(i):
        a = 2 * math.pi * i / N
        q = R * (1 + wave * math.cos(3 * a))
        x, y = q * math.cos(2 * a), q * math.sin(2 * a)
        return cx + y, cy - x   # a quarter turn, so one loop points up
    pts = [P(i) for i in range(N)]
    near = sorted(((i, j) for i in range(0, N, 2) for j in range(i + 60, min(N, i + N - 60), 2)), key=lambda p: math.dist(pts[p[0]], pts[p[1]]))
    at = []
    for i, j in near:
        if len(at) == 6:
            break
        if all(min(abs(i - q), N - abs(i - q)) > 30 and min(abs(j - q), N - abs(j - q)) > 30 for q in at):
            at += [i, j]
    at.sort()
    piece = lambda c, h: smooth([pts[(c + e) % N] for e in range(-h, h + 1, 12)])
    over = at[::2]
    tie = (f'<path class="rope" d="{smooth(pts[::24], True)}"/>' + f'<path class="gap" d="{"".join(piece(c, 36) for c in over)}"/>'
           + f'<path class="rope" d="{"".join(piece(c, 48) for c in over)}"/>')
    shift = left + r * 1.94 + 1.6 - t['box'][0]
    body = (f'<path d="{k["d"]}{nn["d"]}"/><g class="tie" style="transform-origin:{num(cx)}px {num(cy)}px">{tie}</g>'
            f'<circle class="untied" cx="{num(cx)}" cy="{num(cy)}" r="{num(r - rope / 2)}"/>'
            f'<path d="{t["d"]}" transform="translate({num(shift)})"/>')
    return svg(t['box'][2] + shift, body)


def thread():
    """Two words. The thread goes in at every hole: over the left side of the letter, down the hole and out behind the right.
    lead and tail carry it to the edges of the page when the words are on two lines; run is the part through the word."""
    gap, level = 11, -29   # half the space between the words, and the height at which the thread crosses it
    mid = lambda b: ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)
    words = []
    for text in ('Thread the', 'Needle'):
        letters, _ = word(text)
        holed = [g for g in letters if g['holes']]
        words.append((letters, letters[-1]['box'][2], holed, [max(g['holes'], key=lambda b: (b[2] - b[0]) * (b[3] - b[1])) for g in holed]))
    out = []
    for w, (letters, width, holed, holes) in enumerate(words):
        start, end = ((-gap, level) if w else (-gap, -33)), ((width + 13, -25) if w else (width + gap, level))
        pts = [start]
        for b in holes:
            here, a = mid(b), pts[-1]
            if here[0] - a[0] > 55:   # a long way with no hole to go through: let it swing
                pts.append(((a[0] + here[0]) / 2, (a[1] + here[1]) / 2 - 9))
            pts.append(here)
        pts.append(end)
        far = lambda q, dx: (q[0] + dx, q[1])
        prev = far(mid(words[0][3][-1]), -words[0][1] - 2 * gap) if w else (-90, -20)
        after = (width + 40, -27) if w else far(mid(words[1][3][0]), width + 2 * gap)
        lead = smooth([(-900, -18), (-700, -40), (-480, -14), (-260, -40), (-90, -20), start], after=pts[1])
        tail = smooth([end, (width + 90, -14), (width + 230, -44), (width + 380, -16), (width + 560, -38), (width + 760, -24)], before=pts[-2])
        clip, over = '', ''
        for k, (g, b) in enumerate(zip(holed, holes)):
            x = num(mid(b)[0])
            clip += f'<clipPath id="nm{w}{k}"><path d="M{x}-80H{num(g["box"][2] + .5)}V20H{x}Z"/></clipPath>'
            over += f'<path d="{g["d"]}" clip-path="url(#nm{w}{k})"/>'
        needle = ('<g class="needle"><path d="M-4 0C-4-2.7-1-3 3-2.9 26-2.5 48-1.2 68 0 48 1.2 26 2.5 3 2.9-1 3-4 2.7-4 0Z"/>'
                  '<ellipse class="slot" cx="5.4" cy="0" rx="4.6" ry="1.1"/></g>')
        body = (f'<defs>{clip}</defs><path d="{"".join(g["d"] for g in letters)}"/>'
                f'<path class="th lead" d="{lead}"/><path class="th run" d="{smooth(pts, before=prev, after=after)}"/>'
                + ('' if w else f'<path class="th tail" d="{tail}"/>') + over + needle)
        out.append(svg(width, body, 'w2' if w else 'w1'))
    return ''.join(out)


# Where the needle goes in each letter: down the middle of every stroke, a little short of the ends. y goes up here.
SEAMS = {
    'R': ['M10 5V60C10 64.5 12 66.4 16 66.4H22C31 66.4 36 60.5 36 51.3C36 42 31 36 22 36H15', 'M25.4 30.5L35.4 4.5'],
    'u': ['M9.5 46V16C9.5 8.3 12.6 4.5 18 4.5C22 4.5 24.6 6.3 26.6 9.4', 'M31.6 46V5'],
    'n': ['M9.6 46V5', 'M14.6 41C17 44.8 20.6 46.8 24.8 46.8C30 46.8 32.1 43.4 32.1 36V5'],
    'i': ['M9.6 46V5', 'M6.6 63.6H12.8'],
    'g': ['M20 48.4C12.4 48.4 8.7 43.4 8.7 35C8.7 26.6 12.4 21.6 20 21.6C27.6 21.6 31.3 26.6 31.3 35C31.3 43.4 27.6 48.4 20 48.4', 'M33 48.6C34.4 50.6 36 51.4 39 51.4',
          'M12.4 18.6C10 15.8 10.2 11.4 14.4 9', 'M18.5 7.6C30 6.2 35.4 3.4 35.4-3C35.4-9.8 29.8-13.4 20.6-13.4C11.4-13.4 6.4-10.2 6.4-4.8C6.4-.6 9 2.8 13 5.6'],
    'S': ['M32.7 55.5C32 63.4 28 67.4 20.6 67.4C13 67.4 9.2 62.6 9.2 54.7C9.2 47 13 42.4 20.6 37C29 31 33.2 26 33.2 17.4C33.2 9 28.6 4 20.7 4C12.8 4 8.8 8.8 8.6 18'],
    't': ['M12.6 59V15C12.6 8 14.6 4.5 19 4.5C21 4.5 23 4.8 25 5.4', 'M3.2 46.6H8', 'M17.2 46.6H24.6'],
    'c': ['M31.4 35.5C31 43.4 27.6 47.4 20.6 47.4C12 47.4 8.4 41 8.4 26C8.4 10.4 12 4 20.6 4C27.8 4 31.2 8.4 31.6 17.4'],
    'h': ['M9.6 66V5', 'M14.6 41C17 44.8 20.6 46.8 24.8 46.8C30 46.8 32.1 43.4 32.1 36V5'],
}
DASH, GAP = 6.6, 5.4   # as in base.css: every seam's pathLength is set so that these fit it exactly


def seam(d, x):
    """The path moved to its letter with y turned over, and its length."""
    toks = re.findall(r'[A-Z]|-?\d*\.?\d+', d)
    out, i, cmd, cur, length, start = '', 0, '', (0, 0), 0, True
    while i < len(toks):
        if toks[i].isalpha():
            cmd = toks[i]
            i += 1
        take = {'M': 2, 'L': 2, 'H': 1, 'V': 1, 'C': 6}[cmd]
        v = [float(q) for q in toks[i:i + take]]
        i += take
        if cmd == 'H':
            to = (v[0] + x, cur[1])
        elif cmd == 'V':
            to = (cur[0], -v[0])
        else:
            to = (v[-2] + x, -v[-1])
        if cmd == 'C':
            a, b = (v[0] + x, -v[1]), (v[2] + x, -v[3])
            last = cur
            for q in range(1, 41):
                t = q / 40
                p = tuple((1 - t) ** 3 * cur[k] + 3 * (1 - t) ** 2 * t * a[k] + 3 * (1 - t) * t * t * b[k] + t ** 3 * to[k] for k in (0, 1))
                length += math.dist(last, p)
                last = p
            out += f'C{num(a[0])} {num(a[1])} {num(b[0])} {num(b[1])} {num(to[0])} {num(to[1])}'
        elif cmd == 'M':
            out += f'M{num(to[0])} {num(to[1])}'
        else:
            length += math.dist(cur, to)
            out += {'H': f'H{num(to[0])}', 'V': f'V{num(to[1])}', 'L': f'L{num(to[0])} {num(to[1])}'}[cmd]
        cur = to
    return out, length


def running():
    out = []
    for text in ('Running', 'Stitch'):
        letters, _ = word(text)
        sewn = ''
        for g in letters:
            rows = ''
            for d in SEAMS[g['ch']]:
                path, length = seam(d, g['x'])
                m = max(1, round((length + GAP) / (DASH + GAP)))
                rows += f'<path d="{path}" pathLength="{num(m * (DASH + GAP) - GAP)}"/>'
            sewn += f'<g class="sew">{rows}</g>'
        out.append(svg(letters[-1]['box'][2], f'<path d="{"".join(g["d"] for g in letters)}"/>{sewn}'))
    return ''.join(out)


NAMES = {'red-herring': hoodwink, 'knot': knot, 'thread-the-needle': thread, 'running-stitch': running}

if __name__ == '__main__':
    path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
    page = open(path, encoding='utf-8').read()
    for key, make in NAMES.items():
        page, hits = re.subn(rf'(<!--name {key}-->).*?(<!--/name-->)', lambda m: m[1] + make() + m[2], page, flags=re.S)
        print(key, len(make()), 'characters' if hits else 'has no place in the page')
    open(path, 'w', encoding='utf-8').write(page)
