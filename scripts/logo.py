"""Turns the drawing of the elephant into the logo, the icons and the letters of the opening. Usage: python3 scripts/logo.py drawing.webp"""
import sys, json
from PIL import Image, ImageFilter, ImageDraw, ImageChops
src = Image.open(sys.argv[1]).convert('RGB').crop((205, 192, 1049, 1036))  # a square around the head
S = src.width

def mark(size, blur, gain, gamma=1.0, floor=0.10):
    """The letters melted together into a head: opacity from the light, color kept."""
    b = src.filter(ImageFilter.GaussianBlur(blur)).resize((size, size), Image.LANCZOS); out = Image.new('RGBA', (size, size)); px, o = b.load(), out.load()
    for y in range(size):
        for x in range(size):
            r, g, v = px[x, y]; top = max(r, g, v) / 255; a = max(0, min(1, (top - floor) * gain)) ** gamma
            if a <= 0: continue
            k = 228 / max(r, g, v)
            pink = r - g > 14
            c = (245, 138, 160) if pink else tuple(min(255, int(n * k)) for n in (r, g, v)); o[x, y] = (*c, int(a * 255))
    return out

def icon(size, pad, radius, blur, gain, gamma=0.8):
    big = 4; bg = Image.new('RGBA', (size * big, size * big)); ImageDraw.Draw(bg).rounded_rectangle((0, 0, size * big - 1, size * big - 1), radius * size * big, fill=(19, 20, 23, 255)); bg = bg.resize((size, size), Image.LANCZOS)
    m = mark(round(size * (1 - 2 * pad)), blur, gain, gamma); at = (size - m.width) // 2; bg.alpha_composite(m, (at, at)); return bg

# Cut to the head itself, so it fills its place next to the name.
m = mark(112, 5, 5.2, 0.7); m.crop((0, 7, 112, 105)).save('src/art/mark.webp', quality=88, method=6)
icon(32, 0, 0.2, 9, 6.5, 0.6).save('public/icon-32.png', optimize=True)
icon(48, 0.01, 0.2, 8, 6, 0.6).save('public/icon-48.png', optimize=True)
for n, r in ((180, 0), (192, 0.2), (512, 0.2)):
    # From this size on, the letters themselves can be seen.
    i = icon(n, 0.08, r, 2.6 if n < 300 else 0.8, 3.4 if n < 300 else 2.2, 0.7)
    (i.convert('RGB') if n == 180 else i).save(f'public/icon-{n}.png' if n != 512 else 'public/icon.png', optimize=True)

COLS, ROWS = 100, 47
soft = src.filter(ImageFilter.GaussianBlur(3)).resize((COLS, ROWS), Image.BOX); p = soft.load(); lines = []
for y in range(ROWS):
    t = ''
    for x in range(COLS):
        r, g, b = p[x, y]; n = round(min(1, max(0, (max(r, g, b) - 22) / 110)) ** 0.85 * 9)
        t += ' ' if n < 1 else chr(ord('a') + n - 1) if r - g > 14 else str(n)
    lines.append(t.rstrip())
while not lines[0]: lines.pop(0)
while not lines[-1]: lines.pop()
open('src/art/face.ts', 'w').write('/** The elephant of the logo as light values, 1 to 9, and a to i where it is pink. Made by scripts/logo.py. */\nexport const FACE = ' + json.dumps(lines, indent=0).replace('\n]', '\n]') + '\n')
print(len(lines), max(map(len, lines)))
