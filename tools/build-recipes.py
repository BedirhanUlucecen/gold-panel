#!/usr/bin/env python3
"""Rebuild recipes.json for every crafting profession.

Sources (pass the checkouts as arguments):
  --atlasloot  Hoizame/AtlasLootClassic checkout: AtlasLootClassic/Data/Profession.lua (spell -> made item,
               profession, skill, reagents, count) and Recipe.lua (recipe item -> spell).
  --questiedb  Questie/QuestieDB checkout: data/Forever/foreverItemDB.lua (who sells each recipe item) and
               foreverNpcDB.lua (vendor name, zone, which faction it is friendly to).
  --areas      Questie's areatable_classic.csv (zone id -> zone name).
  --cmangos    CMaNGOS classic-db dump (.sql) for limited vendor stock and reputation requirements (optional).
  --scan       KorksanLink.lua SavedVariables files; every recipe the profession window lists (learned or not)
               is added, so Forever-custom recipes show up too. Repeatable.

Blacksmithing and Mining entries already in recipes.json (from Platorc's in-game scan) are kept as they are,
including the hand-written vendor locations. Entry format:
  rec[spellID] = [profession, name, itemID, makes, [[reagentID, n]], skill|null, estimated(0 no, 1 Forever-custom, 2 classic recipe with guessed skill), recipeItemID|null,
                  [[vendorNpcID, limitedStock(0/1)]]]
  npc[npcID]   = [name, where, 'H'|'A'|'N'|'R']   (R = needs reputation)
Needs: pip install lupa
"""
import argparse, csv, json, re, sys
from collections import Counter
from lupa import LuaRuntime

PROF = {1: 'First Aid', 2: 'Blacksmithing', 3: 'Leatherworking', 4: 'Alchemy', 6: 'Cooking', 7: 'Mining',
        8: 'Tailoring', 9: 'Engineering', 10: 'Enchanting', 14: 'Jewelcrafting'}
REP = {59: 'Thorium Brotherhood', 270: 'Zandalar', 529: 'Argent Dawn', 576: 'Timbermaw', 609: 'Cenarion Circle',
       749: 'Hydraxian Waterlords', 910: 'Brood of Nozdormu', 87: 'Bloodsail', 21: 'Booty Bay', 369: 'Gadgetzan',
       577: 'Everlook', 470: 'Ratchet', 510: 'Defilers', 509: 'League of Arathor', 729: 'Frostwolf', 730: 'Stormpike',
       889: 'Warsong Outriders', 890: 'Silverwing', 68: 'Undercity', 76: 'Orgrimmar', 81: 'Thunder Bluff',
       530: 'Darkspear Trolls', 909: 'Darkmoon Faire', 349: 'Ravenholdt', 92: 'Gelkis', 93: 'Magram'}


def lua_table(path, start, end=None):
    """Return the Lua table literal from `start` (the opening brace) in a file."""
    src = open(path, encoding='utf8').read()
    i = src.index(start) + len(start) - 1
    depth = 0
    for j in range(i, len(src)):
        c = src[j]
        if c == '{': depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0: return src[i:j + 1]
    raise ValueError(start)


def luaconv(v):
    if hasattr(v, 'items'):
        d = {k: luaconv(x) for k, x in v.items()}
        if d and all(isinstance(k, int) for k in d) and sorted(d) == list(range(1, len(d) + 1)):
            return [d[k] for k in range(1, len(d) + 1)]
        return d
    return v


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--atlasloot', required=True); ap.add_argument('--questiedb', required=True)
    ap.add_argument('--areas', required=True); ap.add_argument('--cmangos')
    ap.add_argument('--items', default='items.json'); ap.add_argument('--out', default='recipes.json')
    ap.add_argument('--scan', action='append', default=[])
    a = ap.parse_args()
    lua = LuaRuntime(unpack_returned_tuples=True)
    ev = lambda s: luaconv(lua.execute('return ' + s))

    prof = ev(lua_table(f'{a.atlasloot}/AtlasLootClassic/Data/Profession.lua', 'PROFESSION_DATA.CLASSIC = {'))
    recipe = ev(lua_table(f'{a.atlasloot}/AtlasLootClassic/Data/Recipe.lua', 'RECIPE_DATA.CLASSIC = {'))
    spell2plan = {}
    for item, (p, rank, spell) in recipe.items():
        spell2plan.setdefault(spell, item)

    def qdb(name, var):
        src = open(f'{a.questiedb}/data/Forever/{name}', encoding='utf8').read()
        body = src[src.index(f'QuestieDB.{var} = [[') + len(f'QuestieDB.{var} = [['):]
        return lua.execute(body[:body.index(']]\n')] if ']]\n' in body else body.rstrip().rstrip(']'))
    qitems = qdb('foreverItemDB.lua', 'itemData')
    qnpcs = qdb('foreverNpcDB.lua', 'npcData')
    zones = {int(r['ID']): r['AreaName_lang'] for r in csv.DictReader(open(a.areas, encoding='utf8'))}
    ITEMS = json.load(open(a.items, encoding='utf8'))

    limited, reprq = set(), {}
    if a.cmangos:
        sys.path.insert(0, __file__.rsplit('/', 1)[0])
        from sqlp import cols, rows  # noqa
        sql = open(a.cmangos, encoding='utf8', errors='replace').read()
        for r in rows(sql, 'npc_vendor'):
            if r[2]: limited.add((r[0], r[1]))
        c = cols(sql, 'item_template'); iF, iR = c.index('RequiredReputationFaction'), c.index('RequiredReputationRank')
        for r in rows(sql, 'item_template'):
            if r[iF]: reprq[r[0]] = (r[iF], r[iR])

    old = json.load(open(a.out, encoding='utf8'))
    rec = {k: v for k, v in old['rec'].items() if v[0] in ('Blacksmithing', 'Mining')}
    npc = dict(old['npc'])
    have_items = {(v[0], v[2]) for v in rec.values()}

    def vendors(plan):
        q = qitems[plan] if plan else None
        vs = list(q[14].values()) if q and q[14] else []
        out = []
        for n in vs:
            if str(n) not in npc:
                d = qnpcs[n]
                if not d: continue
                zone = zones.get(d[9], '') if d[9] else ''
                fr = d[13] or ''
                fac = 'N' if ('A' in fr and 'H' in fr) else 'H' if 'H' in fr else 'A' if 'A' in fr else 'N'
                where = zone or 'Travelling vendor'
                rq = reprq.get(plan)
                if rq:
                    fac = 'R'; where += f" ({REP.get(rq[0], 'reputation')} rep)"
                npc[str(n)] = [d[1], where, fac]
            out.append([n, 1 if (n, plan) in limited else 0])
        return out

    added = 0
    for spell, v in prof.items():
        v = v + [None] * (8 - len(v)) if isinstance(v, list) else v
        if not isinstance(v, list): continue
        item, p, skill, _lo, _hi, reag, cnt, makes = v[:8]
        name = PROF.get(p)
        if not name or name in ('Blacksmithing', 'Mining') or not item: continue
        if str(item) not in ITEMS: continue
        reag = reag if isinstance(reag, list) else list((reag or {}).values())
        cnt = cnt if isinstance(cnt, list) else list((cnt or {}).values())
        plan = spell2plan.get(spell)
        est = 0
        if skill == 1 and isinstance(_lo, int) and _lo > 40:  # AtlasLoot has no learn skill for some quest/drop recipes
            skill, est = _lo - 25, 2  # 2 = classic recipe, skill guessed; 1 = Forever-custom
        rec[str(spell)] = [name, ITEMS[str(item)][0], item, makes if isinstance(makes, int) and 0 < makes < 100 else 1,
                           [[r, cnt[i] if i < len(cnt) else 1] for i, r in enumerate(reag)], skill, est, plan,
                           vendors(plan) if plan else []]
        have_items.add((name, item)); added += 1

    # In-game scans: Forever-custom recipes (not in the classic data) get skill estimated from item level.
    scanned = 0
    item_prof = {v[2]: v[0] for v in rec.values()}
    for path in a.scan:
        src = open(path, encoding='utf8', errors='replace').read()
        db = luaconv(lua.execute(src.replace('KorksanLinkDB =', 'return', 1)))
        for pname, p in ((db or {}).get('recipes') or {}).items():
            if not pname:  # Forever sometimes reports no profession name (seen for First Aid): tell it by its recipes
                votes = Counter(item_prof[r.get('itemID')] for r in (p.get('recipes') or []) if r.get('itemID') in item_prof)
                if not votes: continue
                pname = votes.most_common(1)[0][0]
            for r in (p.get('recipes') or []):
                rid, item = r.get('recipeID'), r.get('itemID')
                if not rid or not item or str(rid) in rec or (pname, item) in have_items: continue
                il = ITEMS.get(str(item), [None] * 6)[5]
                rec[str(rid)] = [pname, r.get('name') or ITEMS.get(str(item), ['?'])[0], item, r.get('makes') or 1,
                                 [[x['itemID'], x.get('count') or 1] for x in (r.get('reagents') or []) if x.get('itemID')],
                                 min(300, 5 * il + 10) if il and il >= 15 else None, 1, None, []]
                have_items.add((pname, item)); scanned += 1

    vreag = dict(old.get('vreag') or {})
    used = {r[0] for v in rec.values() for r in v[4]}
    for i in used:
        q = qitems[i]
        if str(i) not in vreag and q and q[14] and ITEMS.get(str(i)) and ITEMS[str(i)][1]:
            vreag[str(i)] = ITEMS[str(i)][1]
    npc = {k: v for k, v in npc.items() if any(int(k) == n for x in rec.values() for n, _ in x[8])}
    import datetime
    out = {'v': 2, 'made': datetime.date.today().isoformat(), 'rec': rec, 'npc': npc, 'vreag': vreag}
    json.dump(out, open(a.out, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    print('added', added, 'scanned', scanned, Counter(v[0] for v in rec.values()), 'npcs', len(npc), 'vreag', len(vreag))


if __name__ == '__main__':
    main()
