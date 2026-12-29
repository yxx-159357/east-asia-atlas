"""Optional builder inputs. Run 'python inputs.py' to download; the atlas itself is offline."""
from pathlib import Path
import os, json, urllib.request, time
from concurrent.futures import ThreadPoolExecutor
HERE=Path(__file__).resolve().parent
CACHE=Path(os.environ.get('ATLAS_INPUTS',HERE/'cache')).resolve()
OUT=Path(os.environ.get('ATLAS_OUTPUTS',HERE/'rebuilt')).resolve()
WATER=CACHE/'water'
OUT.mkdir(exist_ok=True,parents=True)
d=json.loads((HERE/'inputs.json').read_text(encoding='utf-8'))
grid=[(z,x,y) for z,a,b,c,e in d['grid'] for x in range(a,b) for y in range(c,e)]
water_urls=d['waterwaymap']
def get_file(item):
    f,url=item
    if f.exists() and f.stat().st_size>0:return
    f.parent.mkdir(exist_ok=True,parents=True)
    for i in range(3):
        try:
            with urllib.request.urlopen(url,timeout=75) as r:
                data=r.read()
            if not data:raise ValueError('empty response')
            if f.suffix=='.geojson':
                assert json.loads(data)['type']=='MultiLineString'
            if f.suffix=='.zip':assert data[:2]==b'PK'
            if f.suffix=='.tif':assert data[:2] in (b'II',b'MM')
            f.write_bytes(data)
            return
        except Exception as err:
            if i==2:return str(f)+' '+str(err)
            time.sleep(2+i*2)
if __name__=='__main__':
    queue=[(CACHE/k,v) for k,v in d['natural_earth'].items()]
    queue.extend((WATER/(k+'.geojson'),v+'geometry.geojson') for k,v in water_urls.items())
    queue.extend((CACHE/'dem'/f'{z}-{x}-{y}.tif',d['dem'].format(z=z,x=x,y=y)) for z,x,y in grid)
    with ThreadPoolExecutor(5) as p:
        failures=[v for v in p.map(get_file,queue) if v]
    if failures:raise SystemExit('Unresolved URLs or schema changes. Check inputs.json.\n'+'\n'.join(failures))
    print('Source files present:',len(queue))
