"""Swap a computer signer clip for a real person's recording.
Usage: python scripts/add-person.py <name> <video file> "<how the page names the signer>"
       <name> is a clip in public/signs, like ask-uber. Trim the video first: hands down, the question, hands down.
The person has to agree before this runs: the clip is public, and Sign-Speak reads it and may keep it. A phone video holds the place and time it was filmed, so everything but the picture is removed. Needs ffmpeg."""
import importlib.util, json, subprocess, sys, time
spec = importlib.util.spec_from_file_location('signs', 'scripts/make-signs.py'); S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)
name, video, who = sys.argv[1:4]
if name.startswith('page-'): sys.exit('The page clips have a time for every sentence, so they cannot be swapped this way.')
signs = json.load(open('data/signs.json', encoding='utf-8')); old = signs[name]; out = f'public/signs/{name}.mp4'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', video, '-map_metadata', '-1', '-map_chapters', '-1', '-an', '-vf', 'crop=min(iw\\,ih*628/512):min(ih\\,iw*512/628),scale=628:512,fps=30', '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], check=True)
if name.startswith('ask-'): subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', '1.2', '-i', out, '-frames:v', '1', '-vf', 'crop=ih:ih,scale=400:400', '-c:v', 'libwebp', '-quality', '80', f'public/signs/{name}.webp'], check=True)
signs[name] = {'english': old['english'], 'signer': who, 'made': time.strftime('%Y-%m-%d'), **S.read(name)}
people = json.load(open('data/people.json', encoding='utf-8')); people[name] = who
samples = json.load(open('data/samples.json', encoding='utf-8')); t = time.localtime()
for s in samples:
    if s['name'] == name: s.update(saved=signs[name]['read_back'], savedOn=time.strftime('%B ', t) + f'{t.tm_mday}, {t.tm_year}')
for path, data in (('data/signs.json', signs), ('data/people.json', people), ('data/samples.json', samples)): json.dump(data, open(path, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
print('asked :', old['english']); print('read  :', signs[name]['read_back'], signs[name]['confidence']); print('If the reading is wrong, keep the old clip: git checkout public/signs data')
