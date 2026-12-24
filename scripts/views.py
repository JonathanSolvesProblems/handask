"""Reads how often each IRS video was watched, from its public YouTube page, into results/views.json.
Run: python scripts/views.py"""
import datetime, json, re, urllib.request
from concurrent.futures import ThreadPoolExecutor

def views(v):
    page = urllib.request.Request(f"https://www.youtube.com/watch?v={v['id']}", headers={'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'en-US'})
    return {'id': v['id'], 'title': v['title'], 'views': int(re.search(r'"viewCount":"(\d+)"', urllib.request.urlopen(page, timeout=25).read().decode('utf-8', 'replace'))[1])}

with ThreadPoolExecutor(6) as pool: rows = list(pool.map(views, json.load(open('data/videos.json', encoding='utf-8'))))
rows.sort(key=lambda r: -r['views'])
json.dump({'date': datetime.date.today().isoformat(), 'videos': rows}, open('results/views.json', 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, indent=1)
print(len(rows), 'videos, middle one', rows[len(rows) // 2]['views'], 'most', rows[0]['views'], rows[0]['title'])
