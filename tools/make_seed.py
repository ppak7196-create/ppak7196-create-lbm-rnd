# seed/*.csv → SeedData.js (Apps Script에서 CSV를 읽을 수 없어 JS로 넣음). 실행: python3 tools/make_seed.py
import csv, json, os
root = os.path.join(os.path.dirname(__file__), '..')
def rows(name):
    return list(csv.DictReader(open(os.path.join(root, 'seed', name), encoding='utf-8-sig', newline='')))
def num(v):
    try: return float(v) if '.' in v else int(v)
    except ValueError: return v
mat = []
for r in rows('seed_원재료.csv'):
    if not r['품명'] or r['품명'] == '품명': continue  # 원본 엑셀 중간 머리글 행
    r['기준수량'], r['출고가'] = num(r['기준수량']), num(r['출고가'])
    mat.append(r)
drink = []
for r in rows('seed_음료.csv'):
    drink.append({'음료ID': r['음료ID'], '베이스구분': r['베이스구분'], '테스트번호': r['테스트번호'], '음료명': r['음료명'],
                  'HOT/ICE': r['HOT_ICE'], '판매가': num(r['판매가']), '비고': r['비고']})
rec = [{'음료ID': r['음료ID'], '버전': r['버전'], '품명': r['품명'], '사용량': num(r['사용량']), '연결': r['원재료_등록여부']}
       for r in rows('seed_레시피.csv')]
out = '/* tools/make_seed.py로 만든 파일. 직접 고치지 말고 seed/*.csv를 고친 뒤 다시 만들 것 */\n'
for k, v in (('SEED_MAT', mat), ('SEED_DRINK', drink), ('SEED_RECIPE', rec)):
    out += 'var %s = %s;\n' % (k, json.dumps(v, ensure_ascii=False))
open(os.path.join(root, 'SeedData.js'), 'w', encoding='utf-8').write(out)
print(len(mat), len(drink), len(rec))
