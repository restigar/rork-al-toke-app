"""Genera los textos legales de iPhone y los .md para la web a partir de las pantallas de Expo.
Uso: python3 scripts/sincronizar-legales.py (correrlo cada vez que cambien los textos en Expo)."""
import re, html, pathlib

FECHA = '2 de enero de 2027'
DOCS = [('politica-privacidad', 'politica', 'Política de Privacidad'),
        ('terminos-condiciones', 'terminos', 'Términos y Condiciones')]
swift = ['// Generado por scripts/sincronizar-legales.py desde las pantallas de Expo. No editar a mano.',
         'import Foundation', '', 'enum TextosLegales {', f'    static let fecha = "{FECHA}"']
pathlib.Path('docs/legales').mkdir(parents=True, exist_ok=True)
for archivo, nombre, titulo in DOCS:
    src = pathlib.Path(f'expo/app/{archivo}.tsx').read_text()
    cuerpo = src.split('<ScrollView', 1)[1].split('<View style={styles.footer}>', 1)[0]
    bloques = re.findall(r'<Text style={styles\.(sectionTitle|subsectionTitle|paragraph|bulletPoint)}>(.*?)</Text>', cuerpo, re.S)
    bloques = [(k, html.unescape(' '.join(t.split()))) for k, t in bloques]
    swift.append(f'    static let {nombre}: [(tipo: String, texto: String)] = [')
    for k, t in bloques:
        swift.append('        ("%s", "%s"),' % (k, t.replace('\\', '\\\\').replace('"', '\\"')))
    swift.append('    ]')
    pre = {'sectionTitle': '\n## ', 'subsectionTitle': '\n### ', 'paragraph': '\n', 'bulletPoint': ''}
    md = [f'# {titulo} — Al Toke', f'\nÚltima actualización: {FECHA}']
    md += [pre[k] + (t.replace('• ', '- ') if k == 'bulletPoint' else t) for k, t in bloques]
    pathlib.Path(f'docs/legales/{archivo}.md').write_text('\n'.join(md) + '\n')
swift.append('}')
pathlib.Path('ios-al-toke-ios/AlTokeIOS/Views/TextosLegales.swift').write_text('\n'.join(swift) + '\n')
