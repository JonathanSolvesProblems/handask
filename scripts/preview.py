"""Makes the eight preview images in docs/preview, in the order the demo tells it.
The numbers are read from results/, so a changed number changes its picture. The screens are frames of my recordings of the live site (broll/stills), which are not in this repository.
Usage: python scripts/preview.py          Needs Pillow and Playwright."""
import base64, io, json, os
from PIL import Image
from playwright.sync_api import sync_playwright

J = lambda p: json.load(open(p, encoding='utf-8')); W, H = 1500, 1000; OUT = 'docs/preview'
uri = lambda path, kind: f'data:{kind};base64,' + base64.b64encode(open(path, 'rb').read()).decode()
def still(name, crop=None):
    im = Image.open(f'broll/stills/{name}.png').convert('RGB'); im = im.crop(crop) if crop else im; b = io.BytesIO(); im.save(b, 'JPEG', quality=93)
    return f'<img class="screen" src="data:image/jpeg;base64,{base64.b64encode(b.getvalue()).decode()}">'
new, now = J('results/new_questions_frozen.json')['score'], J('results/new_questions.json')['score']
base = {(r['engine'], r['set']): r for r in J('results/baseline.json')['runs']}; kw, kws = base['titles and scripts', 'new, typed'], base['titles and scripts', 'ita, signed']
si = {r['name']: r for r in J('results/search_eval.json')['runs']}['ita, signed, no hint']; seen = J('results/views.json')['videos']; videos = J('data/videos.json')
pr = J('results/sample_presses.json')
bar = lambda name, n, of, lamp: f'<div class="bar"><b>{name}</b><span><i style="width:{n / of * 100:.1f}%" class="{"lamp" if lamp else ""}">{n}</i></span></div>'
row = lambda a, b: f'<tr><td>{a}</td><td>{b}</td></tr>'
SHOTS = [
    ('01-ask-and-answer', 'Ask a tax question in ASL. Get answers in ASL.', 'Recorded on the live site', still('answer', (60, 268, 1920, 1056)), 'Alena, a Deaf ASL tutor, signs a question about a scam call. Handask plays the closest IRS video, signed by Patrick at the IRS.'),
    ('02-the-problem', 'The answers are signed. Few people find them.', f'YouTube views, {J("results/views.json")["date"]}', f'<div class="two"><div class="figs"><p><b>{len(videos)}</b>IRS tax videos in ASL that Handask can play</p><p><b>{seen[len(seen) // 2]["views"]:,}</b>views or fewer for half of them, after years online</p><p class="small">To find one, you read a long list of titles in English.</p></div>{still("library", (90, 0, 1350, 806))}</div>', f'The IRS signed these tax videos years ago. Half have {seen[len(seen) // 2]["views"]:,} views or fewer, and to find one you read English titles.'),
    ('03-you-sign', 'You sign. IRIS 5 reads it live.', 'Alena\'s clip plays as the webcam', still('sign', (60, 250, 1920, 1045)), 'The picture itself says when to sign and when to stop, and the words show up while you sign.'),
    ('04-is-this-it', 'It plays the closest video, and asks', 'Alena\'s clip plays as the webcam', still('uber', (60, 226, 1920, 1026)), 'This one starts at the part that matched. Handask asks if it is the right one. If not, one press plays the next video.'),
    ('05-no-video', 'No signed video? It says so.', 'Recorded on the live site', still('refusal', (80, 182, 1360, 806)), 'It never makes up an answer. It links the IRS page and says how to meet a person at the IRS with an ASL interpreter.'),
    ('06-alena', 'A Deaf ASL tutor signs the sample questions', f'Pressed {pr["runs"]} times on the public page', still('samples', (60, 184, 1880, 700)), f'Alena filmed all six in her own ASL. {pr["right"]} of {pr["runs"]} presses ended at the right video or refusal, {pr["read_again"]} of them on a second reading.'),
    ('07-what-changed', 'Two Deaf people tried it, so I changed this', 'Video call, December 29, 2026', '<table><tr><th>What they said or did</th><th>What I changed</th></tr>' + row('The green wall made it look like school', 'The wall is blue, and the headline says "tax question"') + row('It took almost a minute to find the camera button', 'It is the first thing on the page, and it stays after every answer') + row('Signing started before the camera was ready', 'The picture says "Wait", "Sign now" and "Finished? Hands down"') + row('The computer signer was too fast and got words wrong', 'It signs slower, and Alena signs the sample questions herself') + row('The page should be in ASL too', 'Every part has a short ASL version next to the English') + '</table>', 'Two Deaf people tried it on one video call. These are the things they ran into, and what I changed after.'),
    ('08-the-test', 'The right video comes first more often than with keywords', 'results/ in the repository', f'<div class="bars"><h2>{new["has_answer"]} typed questions it had never seen</h2>' + bar('Handask', new['first'], new['has_answer'], 1) + bar('Keyword search', kw['first'], kw['answerable'], 0) + f'<h2>{si["answerable"]} earlier IRS questions, signed by a computer signer, read by IRIS 5</h2>' + bar('Handask', si['first'], si['answerable'], 1) + bar('Keyword search', kws['first'], kws['answerable'], 0) + f'<p class="small">It can\'t always tell when no video answers: it refused {new["refused"]} of {new["no_answer"]}, and for the rest it played the closest one and asked.</p></div>', 'An AI that had not seen the project wrote the typed questions, and the search was frozen in git before it saw them.'),
]
CSS = f"""@font-face{{font-family:A;src:url({uri('node_modules/@fontsource/andika/files/andika-latin-400-normal.woff2', 'font/woff2')})}}@font-face{{font-family:A;font-weight:700;src:url({uri('node_modules/@fontsource/andika/files/andika-latin-700-normal.woff2', 'font/woff2')})}}
*{{box-sizing:border-box;margin:0}}body{{width:{W}px;height:{H}px;padding:44px 60px 40px;display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;background:linear-gradient(#3a5a7e 60%,#213854);color:#f7f9fc;font-family:A;overflow:hidden}}
.top{{display:flex;justify-content:space-between;align-items:center;font-size:24px;color:#d5e0ec}}.top b{{font-size:40px;color:#f7f9fc}}h1{{font-size:52px;line-height:1.2;margin:18px 0 24px;text-wrap:balance}}
#stage{{min-height:0;display:grid;align-items:center;justify-items:center}}.screen{{max-width:100%;max-height:100%;min-height:0;object-fit:contain;border-radius:22px;box-shadow:0 14px 40px #0d1a2a66;display:block}}.foot{{margin-top:18px;font-size:22px;color:#d5e0ec;text-align:right}}
.two{{display:grid;grid-template-columns:480px 1fr;gap:48px;align-items:center;height:100%}}.figs p{{font-size:30px;line-height:1.35;margin-bottom:34px}}.figs b{{display:block;font-size:104px;line-height:1.1;color:#ffd66b}}.small{{color:#d5e0ec;font-size:26px!important;line-height:1.4}}
table{{width:100%;border-collapse:collapse;background:#172a40;border-radius:22px;overflow:hidden}}td,th{{text-align:left;padding:15px 32px;font-size:28px;line-height:1.3;width:50%;vertical-align:top}}th{{color:#ffd66b;font-size:26px}}tr+tr td{{border-top:2px solid #2c4664}}
.bars{{width:100%}}.bars h2{{font-size:32px;margin:0 0 14px}}.bar{{display:grid;grid-template-columns:270px 1fr;align-items:center;margin-bottom:14px;font-size:32px}}.bar+h2{{margin-top:36px}}.bar span{{background:#213854;border-radius:14px;height:78px}}.bar i{{display:block;height:100%;border-radius:14px;background:#d5e0ec;color:#172a40;font:700 46px/78px A;padding-left:22px}}.bar .lamp{{background:#ffd66b}}.bars .small{{margin-top:26px}}"""
os.makedirs(OUT, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(channel='msedge'); pg = b.new_page(viewport={'width': W, 'height': H})
    for name, title, badge, hero, caption in SHOTS:
        assert len(caption) <= 140, (name, len(caption))
        pg.set_content(f'<style>{CSS}</style><div class="top"><b>handask</b><span>{badge}</span></div><h1>{title}</h1><div id="stage">{hero}</div><div class="foot">handask.vercel.app</div>'); pg.evaluate('document.fonts.ready'); pg.wait_for_timeout(250)
        over = pg.evaluate("()=>{const s=document.getElementById('stage').getBoundingClientRect();return Math.max(...[...document.querySelectorAll('#stage *')].map(e=>{const r=e.getBoundingClientRect();return Math.max(r.bottom-s.bottom,s.top-r.top,r.right-s.right,s.left-r.left)}))}")
        pg.screenshot(path=f'{OUT}/{name}.jpg', type='jpeg', quality=88); print('CUT OFF' if over > 2 else 'ok', name, f'{os.path.getsize(f"{OUT}/{name}.jpg") // 1024} KB')
    b.close()
text = open('README.md', encoding='utf-8').read(); cell = lambda s: f'<img src="{OUT}/{s[0]}.jpg" alt="{s[1]}"><br>{s[4]}'
table = '| | |\n|---|---|\n' + '\n'.join(f'| {cell(a)} | {cell(c)} |' for a, c in zip(SHOTS[::2], SHOTS[1::2])); a, c = '<!-- previews -->\n', '\n<!-- /previews -->'
if a in text: open('README.md', 'w', encoding='utf-8', newline='').write(text.split(a)[0] + a + table + c + text.split(c)[1])
os.makedirs('tmp', exist_ok=True); sheet = Image.new('RGB', (2000, 2 * 334), '#777')
for i, s in enumerate(SHOTS): sheet.paste(Image.open(f'{OUT}/{s[0]}.jpg').resize((498, 332)), ((i % 4) * 500, (i // 4) * 334))
sheet.save('tmp/preview-sheet.jpg')
