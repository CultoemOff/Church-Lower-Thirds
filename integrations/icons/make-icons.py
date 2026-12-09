# Renders the Stream Deck / Ulanzi key images and icons from the SVG glyphs below.
# Dev-only tool (needs Python + Playwright); the PNGs it writes are committed.
#   python integrations/icons/make-icons.py
import os, math
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SD = os.path.join(ROOT, 'streamdeck', 'imgs')
UL = os.path.join(ROOT, 'ulanzi', 'resources')
SRC = os.path.join(ROOT, 'icons', 'svg')

TEXT = '#eef2f8'
ACCENT = '#4f7cff'
MUTED = '#95a0b0'

# 24-unit glyphs in the style of the app icons (stroke 1.8, round caps). Most show a screen
# with the element where it sits on it.
SCREEN = '<rect x="3" y="4.5" width="18" height="13" rx="2"/>'
FILL = ' fill="currentColor" stroke="none"'
GLYPHS = {
    'lower': SCREEN + '<rect x="5.5" y="11.2" width="9" height="2.2" rx="1"' + FILL + '/><rect x="5.5" y="14.2" width="6" height="1.3" rx=".65"' + FILL + '/>',
    'name': '<circle cx="12" cy="8" r="3.4"/><path d="M5 19.5c.6-3.9 3.4-6 7-6s6.4 2.1 7 6"/>',
    'top': SCREEN + '<rect x="5.3" y="6.8" width="6.4" height="2.6" rx="1.3"' + FILL + '/>',
    'bug': SCREEN + '<circle cx="17" cy="8.6" r="1.9"' + FILL + '/>',
    'ticker': SCREEN + '<path d="M3.6 14.2h16.8"/><path d="M6 15.9h4M12 15.9h2M16 15.9h2.5" stroke-width="1.2"/>',
    'card': '<rect x="4" y="4" width="6.4" height="6.4" rx="1.2"/><rect x="13.6" y="4" width="6.4" height="6.4" rx="1.2"/><rect x="4" y="13.6" width="6.4" height="6.4" rx="1.2"/><path d="M13.6 13.6h2.6v2.6h-2.6zM17.6 17.6H20V20h-2.400z"' + FILL + '/><path d="M17.9 13.8H20M13.8 17.9V20"/>',
    'agenda': '<rect x="3.500" y="5" width="17" height="15" rx="2"/><path d="M3.500 9.500h17M8 3v4M16 3v4M7.500 13.500h3M13.500 13.500h3M7.500 16.800h3"/>',
    'social': '<path d="M9.800 13.200a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1"/><path d="M14.200 10.800a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
    'comment': '<path d="M4 5.500h16v10.500h-8.500L7 20v-4H4Z"/><path d="M8 9.300h8M8 12.300h5"/>',
    'countdown': '<circle cx="12" cy="13" r="7.500"/><path d="M12 9v4.200l2.600 1.600M9.500 3h5"/>',
    'raffle': '<rect x="4" y="4" width="16" height="16" rx="3.200"/><circle cx="8.600" cy="8.600" r="1.150"' + FILL + '/><circle cx="15.400" cy="8.600" r="1.150"' + FILL + '/><circle cx="12" cy="12" r="1.150"' + FILL + '/><circle cx="8.600" cy="15.400" r="1.150"' + FILL + '/><circle cx="15.400" cy="15.400" r="1.150"' + FILL + '/>',
    'raffle-draw': None,
    'raffle-reset': '<path d="M19.500 12a7.500 7.500 0 1 1-2.400-5.500"/><path d="M19.800 4.200v4.300h-4.300"/>',
    'rundown-next': '<path d="M4 6h9M4 12h6M4 18h9"/><path d="m15.500 8 4.500 4-4.500 4Z"' + FILL + '/>',
    'rundown-prev': '<path d="M11 6h9M14 12h6M11 18h9"/><path d="m8.500 8-4.500 4 4.500 4Z"' + FILL + '/>',
    'rundown-restart': '<path d="M4.500 12a7.500 7.500 0 1 0 2.400-5.500"/><path d="M4.200 4.200v4.300h4.300"/><path d="M9 12h6M9 15h4" stroke-width="1.400"/>',
    'profile': '<rect x="4" y="3.500" width="16" height="17" rx="2.200"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    'hideall': SCREEN + '<path d="M8.500 20.500h7M9.500 8.500l5 5M14.500 8.500l-5 5"/>',
}
GLYPHS['raffle-draw'] = GLYPHS['raffle']

# Keys that also show a title (preset name, camera name) keep the glyph in the upper half.
TITLED = None  # every key shows a title: the glyph sits in the upper half

def glyph(name, color, size, x, y, width=1.8):
    return (f'<g transform="translate({x} {y}) scale({size / 24})" fill="none" stroke="{color}" '
            f'stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round" color="{color}">{GLYPHS[name]}</g>')

def key_svg(name):
    on = name.endswith('-on')
    base = name[:-3] if on else name
    bg = ('<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">'
          + (f'<stop offset="0" stop-color="#22377a"/><stop offset="1" stop-color="#141d3d"/>' if on
             else '<stop offset="0" stop-color="#1f2531"/><stop offset="1" stop-color="#11151c"/>')
          + '</linearGradient></defs><rect width="144" height="144" fill="url(#g)"/>')
    border = (f'<rect x="4" y="4" width="136" height="136" rx="18" fill="none" stroke="{ACCENT}" stroke-width="6"/>' if on
              else '<rect x="2.5" y="2.5" width="139" height="139" rx="20" fill="none" stroke="#2d3542" stroke-width="3"/>')
    color = '#ffffff' if on else TEXT
    g = glyph(base, color, 56, 44, 14, 2)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 144">{bg}{border}{g}</svg>'

def mono_svg(name, color='#ffffff', pad=1.5):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-pad} {-pad} {24 + 2 * pad} {24 + 2 * pad}">'
            f'<g fill="none" stroke="{color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" color="{color}">{GLYPHS[name]}</g></svg>')

def plugin_svg():
    # The program's own icon: the cross and a lower third.
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">'
            '<defs><linearGradient id="e-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0d4aa8"/><stop offset="1" stop-color="#001d52"/></linearGradient></defs>'
            '<path d="M64 8h128a56 56 0 0 1 56 56v128a56 56 0 0 1-56 56H64A56 56 0 0 1 8 192V64A56 56 0 0 1 64 8Z" fill="url(#e-bg)"/>'
            '<path d="M110 28h36v30h46v36h-46v60h-36V94H64V58h46Z" fill="#3a78e0"/>'
            '<rect x="28" y="136" width="16" height="90" rx="8" fill="#fbbf24"/>'
            '<rect x="54" y="136" width="174" height="50" rx="14" fill="#ffffff"/>'
            '<rect x="72" y="153" width="124" height="16" rx="8" fill="#14171d"/>'
            '<rect x="54" y="194" width="128" height="32" rx="12" fill="#2f56d9"/>'
            '<rect x="70" y="205" width="82" height="10" rx="5" fill="#ffffff"/></svg>')

ELEMENTS = ['lower', 'top', 'card', 'bug', 'ticker', 'agenda', 'social', 'comment', 'countdown', 'raffle']
KEYS = (ELEMENTS + [e + '-on' for e in ELEMENTS] + ['name', 'name-on', 'profile', 'profile-on', 'hideall',
        'rundown-next', 'rundown-prev', 'rundown-restart', 'raffle-draw', 'raffle-reset'])
ACTIONS = {'element': 'top', 'name': 'name', 'rundown': 'rundown-next', 'raffle': 'raffle', 'profile': 'profile', 'hideall': 'hideall'}

def main():
    os.makedirs(SRC, exist_ok=True)
    for d in [os.path.join(SD, 'keys'), os.path.join(SD, 'actions'), os.path.join(UL, 'keys'), os.path.join(UL, 'actions')]:
        os.makedirs(d, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        pg = b.new_page()
        def render(svg, size, out):
            pg.set_viewport_size({'width': size, 'height': size})
            pg.set_content(f'<html><body style="margin:0;background:transparent">'
                           f'<div style="width:{size}px;height:{size}px">{svg.replace("<svg ", f"<svg width=\"{size}\" height=\"{size}\" ", 1)}</div></body></html>')
            pg.screenshot(path=out, omit_background=True, clip={'x': 0, 'y': 0, 'width': size, 'height': size})
        for k in KEYS:
            svg = key_svg(k)
            open(os.path.join(SRC, f'key-{k}.svg'), 'w').write(svg)
            render(svg, 72, os.path.join(SD, 'keys', f'{k}.png'))
            render(svg, 144, os.path.join(SD, 'keys', f'{k}@2x.png'))
            render(svg, 196, os.path.join(UL, 'keys', f'{k}.png'))
        for action, g in ACTIONS.items():
            svg = mono_svg(g)
            render(svg, 20, os.path.join(SD, 'actions', f'{action}.png'))
            render(svg, 40, os.path.join(SD, 'actions', f'{action}@2x.png'))
            render(key_svg(g), 72, os.path.join(UL, 'actions', f'{action}.png'))
        cat = mono_svg('lower')
        render(cat, 28, os.path.join(SD, 'category.png'))
        render(cat, 56, os.path.join(SD, 'category@2x.png'))
        render(mono_svg('lower', '#ffffff', 2), 56, os.path.join(UL, 'category.png'))
        render(plugin_svg(), 256, os.path.join(SD, 'plugin.png'))
        render(plugin_svg(), 512, os.path.join(SD, 'plugin@2x.png'))
        render(plugin_svg(), 196, os.path.join(UL, 'plugin.png'))
        b.close()

if __name__ == '__main__':
    main()
