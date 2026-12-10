#!/usr/bin/env python3
"""Pasa los colores de Ronda del violeta a la identidad de Gervital (bordó, rosa, crema) y los avisos a bermellón.
Se corrió una sola vez (10/12/2026, compilación 21). Queda como registro del mapa de colores."""
import re, sys, pathlib
X = {'86428F':'5B1E36','74387C':'46182C','2E1634':'46182C','A868B2':'A75C7B','A35BAD':'A75C7B','C99AD1':'C99AAE',
 'F3ECF4':'F3E4EA','F3EDF4':'F3E4EA','F0DDF2':'F3E4EA','F5E9F6':'F6EAEF','F4EAF5':'F6EAEF','E4D3E8':'E9D0DA','DCC8DF':'E3C5D1','CDB5D1':'C99AAE',
 '57405E':'7A3654','3D2B44':'5B1E36','3A2840':'53203A','1E1222':'33111F',
 'F6F4F9':'FAF4EE','F9F6F9':'FAF4EE','EFEDF1':'F1E8DF','EFECF2':'F1E8DF','F6F3F7':'F5EDE5','F1EDF2':'F1E8DF','E6E3E9':'EBE0D6',
 'E4E1E7':'E9DED4','ECE5EE':'E9DED4','CFCAD3':'D6C8BC','D9CEDC':'D6C8BC',
 '1F1B22':'2A1219','1E1421':'2A1219','5B5560':'5C4A4E','5E4E62':'5C4A4E','6B6570':'6E5C5F','8A7C8E':'6E5C5F',
 'B3261E':'B5330A','A8283A':'B5330A','B0303F':'B5330A','8E1F2E':'B5330A','6E1B2A':'8C2605','FBE9E7':'FDEADF','FBE7EA':'FDEADF','FFF8F7':'FFF6F0','E8638A':'F08A5D',
 'CDBBD1':'D9BFCA','E6DAE8':'EBDCE2','A897AC':'B79CA7'}
RGBA = {'134, 66, 143':'91, 30, 54','46, 22, 52':'70, 24, 44','74, 40, 84':'91, 30, 54','47, 27, 51':'70, 24, 44','28, 14, 32':'51, 17, 31','94, 44, 102':'91, 30, 54','31, 27, 34':'42, 18, 25','30, 20, 33':'42, 18, 25'}
def tema(t):
    t = t.replace('rgba(134, 66, 143, .16)', '#EFD9E2').replace('rgba(134, 66, 143, .24)', '#E9D0DA')
    t = re.sub(r'#([0-9a-fA-F]{6})\b', lambda m: '#' + X.get(m.group(1).upper(), m.group(1)), t)
    t = re.sub(r'0xFF([0-9A-F]{6})\b', lambda m: '0xFF' + X.get(m.group(1), m.group(1)), t)
    for a, b in RGBA.items(): t = t.replace('rgba(' + a + ',', 'rgba(' + b + ',')
    return t
if __name__ == '__main__':
    for f in sys.argv[1:]:
        p = pathlib.Path(f); s = p.read_text(); n = tema(s)
        if n != s: p.write_text(n); print('cambiado', f)
