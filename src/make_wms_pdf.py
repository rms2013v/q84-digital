"""Build downloads/q84-d365-scm-warehouse-questionnaire.pdf from the questionnaire's own data.

The questions (G, S, P) are read from src/wms_questionnaire.html, so the PDF and the web page stay in step.
Needs the local server on http://localhost:8484 (it serves fonts and images) and Google Chrome.
Chrome cannot write fillable fields, so the template marks each field with a link to https://f.q84/<cb|tx|ta>/<name>.
Chrome prints those as link boxes on the right page, then this script swaps each one for a real form field with pypdf.
Run from the repo root with a Python that has pypdf:  python3 src/make_wms_pdf.py
"""
import os, re, subprocess, sys
from pypdf import PdfReader, PdfWriter
from pypdf.generic import (ArrayObject, BooleanObject, DictionaryObject, NameObject, NumberObject,
                           StreamObject, TextStringObject)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'src')
OUT = os.path.join(ROOT, 'downloads', 'q84-d365-scm-warehouse-questionnaire.pdf')
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'


def add_fields(path):
    w = PdfWriter(clone_from=PdfReader(path))
    helv = DictionaryObject({NameObject('/Type'): NameObject('/Font'), NameObject('/Subtype'): NameObject('/Type1'),
                             NameObject('/BaseFont'): NameObject('/Helvetica'), NameObject('/Encoding'): NameObject('/WinAnsiEncoding')})
    zadb = DictionaryObject({NameObject('/Type'): NameObject('/Font'), NameObject('/Subtype'): NameObject('/Type1'),
                             NameObject('/BaseFont'): NameObject('/ZapfDingbats')})
    helv_ref, zadb_ref = w._add_object(helv), w._add_object(zadb)

    def stream(content, size, font=None):
        st = StreamObject()
        st.set_data(content.encode('latin-1'))
        st.update({NameObject('/Type'): NameObject('/XObject'), NameObject('/Subtype'): NameObject('/Form'),
                   NameObject('/BBox'): ArrayObject([NumberObject(0), NumberObject(0), NumberObject(size[0]), NumberObject(size[1])])})
        if font: st[NameObject('/Resources')] = DictionaryObject({NameObject('/Font'): DictionaryObject({NameObject('/ZaDb'): font})})
        return w._add_object(st)

    fields, counts = ArrayObject(), {'cb': 0, 'tx': 0, 'ta': 0}
    for page in w.pages:
        keep = ArrayObject()
        for ref in page.get('/Annots', []) or []:
            a = ref.get_object()
            uri = a.get('/A', {}).get('/URI', '') if a.get('/Subtype') == '/Link' else ''
            m = re.match(r'https://f\.q84/(cb|tx|ta)/([\w-]+)', str(uri))
            if not m:
                keep.append(ref); continue
            kind, name = m.groups()
            x1, y1, x2, y2 = [float(v) for v in a['/Rect']]
            f = DictionaryObject({NameObject('/Type'): NameObject('/Annot'), NameObject('/Subtype'): NameObject('/Widget'),
                                  NameObject('/T'): TextStringObject(name), NameObject('/F'): NumberObject(4),
                                  NameObject('/Rect'): ArrayObject([NumberObject(round(v, 2)) for v in (x1 + .5, y1 + .5, x2 - .5, y2 - .5)]),
                                  NameObject('/P'): page.indirect_reference})
            if kind == 'cb':
                wd, ht = x2 - x1 - 1, y2 - y1 - 1
                fs = max(6, min(wd, ht) * .85)
                on = stream(f'q 0.118 0.227 0.541 rg BT /ZaDb {fs:.1f} Tf {(wd - fs * .8) / 2:.2f} {(ht - fs * .75) / 2 + .3:.2f} Td (4) Tj ET Q', (wd, ht), zadb_ref)
                off = stream('', (wd, ht))
                f.update({NameObject('/FT'): NameObject('/Btn'), NameObject('/V'): NameObject('/Off'), NameObject('/AS'): NameObject('/Off'),
                          NameObject('/MK'): DictionaryObject({NameObject('/CA'): TextStringObject('4')}),
                          NameObject('/DA'): TextStringObject('/ZaDb 0 Tf 0.118 0.227 0.541 rg'),
                          NameObject('/AP'): DictionaryObject({NameObject('/N'): DictionaryObject({NameObject('/Yes'): on, NameObject('/Off'): off})})})
            else:
                f.update({NameObject('/FT'): NameObject('/Tx'), NameObject('/DA'): TextStringObject('/Helv 9 Tf 0.07 0.13 0.24 rg'),
                          NameObject('/V'): TextStringObject('')})
                if kind == 'ta': f[NameObject('/Ff')] = NumberObject(4096)  # multiline
            counts[kind] += 1
            r = w._add_object(f)
            keep.append(r); fields.append(r)
        page[NameObject('/Annots')] = keep
    w._root_object[NameObject('/AcroForm')] = DictionaryObject({
        NameObject('/Fields'): fields, NameObject('/NeedAppearances'): BooleanObject(True),
        NameObject('/DA'): TextStringObject('/Helv 9 Tf 0 g'),
        NameObject('/DR'): DictionaryObject({NameObject('/Font'): DictionaryObject({NameObject('/Helv'): helv_ref, NameObject('/ZaDb'): zadb_ref})})})
    w.add_metadata({'/Title': 'D365 SCM Warehouse Management Questionnaire', '/Author': 'Q84 Digital',
                    '/Subject': 'Design questionnaire for a new warehouse in Microsoft Dynamics 365 Supply Chain Management'})
    w.compress_identical_objects()
    with open(path, 'wb') as fh: w.write(fh)
    return counts

tool = open(os.path.join(SRC, 'wms_questionnaire.html'), encoding='utf-8').read()
g = re.search(r'^const G=.*?;$', tool, re.M).group(0)
s = re.search(r'^const S=\[.*?^\];$', tool, re.M | re.S).group(0)
p = re.search(r'^const P=.*?;$', tool, re.M).group(0)
page = open(os.path.join(SRC, 'wms_pdf_template.html'), encoding='utf-8').read().replace('/*DATA*/', '\n'.join((g, s, p)))

tmp_dir = os.path.join(ROOT, '_tmp')
os.makedirs(tmp_dir, exist_ok=True)
tmp = os.path.join(tmp_dir, 'wms-print.html')
open(tmp, 'w', encoding='utf-8').write(page)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
try:
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--no-pdf-header-footer', '--virtual-time-budget=10000',
                    f'--print-to-pdf={OUT}', 'http://localhost:8484/_tmp/wms-print.html'],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
finally:
    os.remove(tmp)
    if not os.listdir(tmp_dir): os.rmdir(tmp_dir)
c = add_fields(OUT)
print('Wrote', os.path.relpath(OUT, ROOT), os.path.getsize(OUT) // 1024, 'KB,', c['cb'], 'checkboxes,', c['tx'] + c['ta'], 'text fields')
