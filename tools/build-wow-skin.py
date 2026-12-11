"""Build img/wow/ (the WoW skin's textures) from a checkout of https://github.com/Gethe/wow-ui-textures (live branch).
Usage: python3 tools/build-wow-skin.py PATH_TO_wow-ui-textures
Only the textures the skin uses are copied. Backdrop edge files (8 segments in a row: L, R, T, B, TL, TR, BL, BR)
are turned into 9-slice images for CSS border-image; buttons and tabs are cropped to their visible area."""
import os, sys
from PIL import Image

SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'img', 'wow')
os.makedirs(OUT, exist_ok=True)

def load(p): return Image.open(os.path.join(SRC, p)).convert('RGBA')
def save(im, name): im.save(os.path.join(OUT, name), optimize=True)

def nine(p, name):
    im = load(p); s = im.height
    seg = [im.crop((i*s, 0, i*s+s, s)) for i in range(8)]
    o = Image.new('RGBA', (3*s, 3*s), (0, 0, 0, 0))
    o.paste(seg[4], (0, 0)); o.paste(seg[5], (2*s, 0)); o.paste(seg[6], (0, 2*s)); o.paste(seg[7], (2*s, 2*s))
    o.paste(seg[0], (0, s)); o.paste(seg[1], (2*s, s))
    o.paste(seg[2].rotate(-90), (s, 0)); o.paste(seg[3].rotate(-90), (s, 2*s))
    save(o, name)

def crop(p, box, name): save(load(p).crop(box), name)
def copy(p, name): save(load(p), name)

nine('DialogFrame/UI-DialogBox-Border.PNG', 'dialog-border.png')
nine('DialogFrame/UI-DialogBox-Gold-Border.PNG', 'dialog-gold-border.png')
nine('Tooltips/UI-Tooltip-Border.PNG', 'tooltip-border.png')
copy('DialogFrame/UI-DialogBox-Background-Dark.PNG', 'dialog-bg.png')
# main tabs: the auction house bar with its bottom edge taken off (middle rows carried down), so it opens onto the panel
_b = load('AUCTIONFRAME/UI-AuctionFrame-FilterBg.PNG').crop((0, 0, 136, 20)); _o = _b.copy()
for _y in range(13, 20): _o.paste(_b.crop((0, 12, 136, 13)), (0, _y))
save(_o, 'tab-bar-open.png')
copy('FrameGeneral/UI-Background-Marble.PNG', 'marble.png')
crop('DialogFrame/UI-DialogBox-Header.PNG', (118, 2, 394, 80), 'header.png')
crop('DialogFrame/UI-DialogBox-Divider.PNG', (0, 0, 193, 16), 'divider.png')
for st in ('Up', 'Down', 'Disabled'):
    crop(f'Buttons/UI-Panel-Button-{st}.PNG', (0, 0, 80, 22), f'button-red-{st.lower()}.png')
crop('Buttons/UI-SILVER-BUTTON-UP.PNG', (0, 0, 80, 26), 'button-silver-up.png')
crop('Buttons/UI-SILVER-BUTTON-DOWN.PNG', (0, 0, 80, 26), 'button-silver-down.png')
crop('PaperDollInfoFrame/UI-CHARACTER-ACTIVETAB.PNG', (5, 1, 123, 38), 'tab-active.png')
crop('PaperDollInfoFrame/UI-CHARACTER-INACTIVETAB.PNG', (7, 0, 120, 30), 'tab-inactive.png')
# closed tab boxes for the filter chips: the tab's rounded bottom edge mirrored onto the top
for nm in ('tab-active', 'tab-inactive'):
    _t = Image.open(os.path.join(OUT, nm + '.png')); _w, _h = _t.size; _c = _t.copy()
    _c.paste(_t.transpose(Image.FLIP_TOP_BOTTOM).crop((0, 0, _w, _h // 2)), (0, 0)); save(_c, nm + '-closed.png')
crop('COMMON/Common-Input-Border.PNG', (0, 0, 128, 20), 'input.png')
for st in ('Up', 'Down', 'Check', 'Highlight'):
    crop(f'Buttons/UI-CheckBox-{st}.PNG', (4, 4, 28, 28), f'check-{st.lower()}.png')
crop('Buttons/UI-ScrollBar-Knob.PNG', (5, 6, 26, 25), 'scroll-knob.png')
for d in ('Up', 'Down'):
    for st in ('Up', 'Down', 'Disabled'):
        crop(f'Buttons/UI-ScrollBar-Scroll{d}Button-{st}.PNG', (6, 7, 26, 25), f'scroll-{d.lower()}-{st.lower()}.png')
for st in ('Up', 'Down', 'Highlight'):
    copy(f'Buttons/UI-Panel-MinimizeButton-{st}.PNG', f'close-{st.lower()}.png')
crop('AUCTIONFRAME/UI-AuctionFrame-FilterBg.PNG', (0, 0, 136, 20), 'filter-bg.png')
# top bar: Ragefire Chasm art from the dungeon journal (Orgrimmar), trimmed to the picture
_im = load('EncounterJournal/UI-EJ-BACKGROUND-RagefireChasm.PNG'); _im.crop(_im.getbbox()).convert('RGB').save(os.path.join(OUT, 'ragefire.jpg'), quality=88)
crop('COMMON/UI-Goldborder-_tile.PNG', (0, 0, 256, 32), 'gold-trim.png')
# site logo (all looks): the gold coin stack icon, 64px with its icon border
save(load('ICONS/INV_Misc_Coin_02.PNG'), os.path.join('..', 'logo-coins.png'))
# row highlights: the game draws these additively; turn black into transparency so CSS can lay them over the rows
def additive(p, name):
    im = load(p); px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]; m = max(r, g, b)
            px[x, y] = (0, 0, 0, 0) if m == 0 else (min(255, r * 255 // m), min(255, g * 255 // m), min(255, b * 255 // m), m * a // 255)
    save(im, name)
additive('QUESTFRAME/UI-QuestTitleHighlight.PNG', 'hl-quest.png')
# gold total plate: the loot toast's gold-rimmed money plate; its inner box is painted over with a stretched column of the plate
from PIL import Image as _I
t = load('LootFrame/LootToast.PNG').crop((585, 83, 818, 137)); W, H = t.size
t.paste(t.crop((24, 6, 40, H - 5)).resize((W - 14, H - 11), _I.BILINEAR), (7, 6))
save(t, 'plate-loot.png')
# goal bar: the achievement progress bar frame, filled with the plain status bar texture tinted in CSS
save(load('ACHIEVEMENTFRAME/UI-Achievement-ProgressBar-Border.PNG').crop((2, 2, 222, 23)), 'bar-ach.png')
save(load('TARGETINGFRAME/UI-StatusBar.PNG'), 'statusbar.png')
# Bags / Bank / Mail filter icons: the game's sack, treasure chest and letter icons, trimmed of their dark rim
for src, name in [('ICONS/INV_Misc_Bag_10.PNG', 'icon-bags.png'), ('ICONS/ACHIEVEMENT_GUILDPERK_MOBILEBANKING.PNG', 'icon-bank.png'), ('ICONS/INV_Letter_15.PNG', 'icon-mail.png')]:
    im = load(src); w, h = im.size; save(im.crop((w // 16, h // 16, w - w // 16, h - h // 16)).resize((40, 40), Image.LANCZOS), name)
# tab icons and the settings gear: in-game icons, trimmed of their dark rim
for src, name in [('INV_Misc_Note_01', 'tab-todo'), ('Trade_Herbalism', 'tab-gather'), ('INV_Misc_Bag_08', 'tab-inv'), ('achievement_Goblinhead', 'tab-goblin'), ('Trade_BlackSmithing', 'tab-craft'), ('INV_Misc_Spyglass_02', 'tab-market'), ('INV_Misc_Gear_01', 'icon-gear')]:
    im = load('ICONS/' + src + '.PNG'); w, h = im.size; save(im.crop((w // 16, h // 16, w - w // 16, h - h // 16)).resize((48, 48), Image.LANCZOS), name + '.png')
# character portraits: the game's race/sex portraits (shown in a round frame when the export carries race and sex)
import glob as _g
for f in sorted(_g.glob(os.path.join(SRC, 'CHARACTERFRAME', '*'))):
    b = os.path.basename(f)
    if b.upper().startswith('TEMPORARYPORTRAIT-'):
        _, sex, race = b[:-4].lower().split('-', 2)
        save(load('CHARACTERFRAME/' + b), f'portrait-{sex}-{race}.png')
# Not built here: class-*.png (classic class icons) and portrait-ring.png (gold portrait ring) were cut by hand from the same texture repo;
# img/top-beach.jpg is Bedo's own sunset picture for the WoW top bar.
print('wrote', sorted(os.listdir(OUT)))
