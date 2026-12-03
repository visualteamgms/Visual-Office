"""สร้าง data/status.json และ data/log.json ของหน้า GitHub จากฐานข้อมูลหน้า AI Office บน Claude
ใช้: python3 tools/sync_data.py status_docs.json log_docs.json
แต่ละไฟล์ = รายการ [{"id": ..., "data": {...}}, ...] ตามที่ db_list ให้มา (collection status และ log)
"""
import json, sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def docs(p):
    j = json.load(open(p, encoding='utf-8'))
    if isinstance(j, dict): j = j.get('docs') or j.get('documents') or list(j.values())
    return [d for d in j if isinstance(d, dict) and 'id' in d and isinstance(d.get('data'), dict)]
st = {d['id']: d['data'] for d in docs(sys.argv[1])}
lg = sorted((d['data'] for d in docs(sys.argv[2])), key=lambda x: str(x.get('date', '')), reverse=True)[:14]
if not st or not lg: sys.exit('ข้อมูลว่าง ไม่เขียนทับ')
json.dump(st, open(os.path.join(ROOT, 'data/status.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
with open(os.path.join(ROOT, 'data/log.json'), 'w', encoding='utf-8') as f:
    f.write('[\n' + ',\n'.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in lg) + '\n]\n')
print('status', len(st), 'คน · log', [x.get('date') for x in lg])
