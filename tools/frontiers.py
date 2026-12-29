"""Extract inland linework only. All masks delete doubtful portions, never add edges."""
import json, hashlib, zipfile, shapefile
import shapely as sg
from shapely.geometry import shape, box, LineString
from inputs import CACHE, OUT, get_file
url='https://raw.githubusercontent.com/Seshat-Global-History-Databank/cliopatria/v0.2.2/cliopatria.geojson.zip'
f=CACHE/'clio.zip'
error=get_file((f,url))
if error:raise RuntimeError(error)
assert hashlib.file_digest(f.open('rb'),'sha256').hexdigest()=='20d8e38baf8ea958d149883bc9b8e10f72c703bfdc79cb655b4fe16534c2f003'
# Study area and exclusions are filters on the source lines, NOT polygon crops.
region=box(66,16,150,64)
land=sg.union_all([shape(s.__geo_interface__).intersection(region) for s in
                   shapefile.Reader(str(CACHE/'land.zip')).iterShapes(bbox=region.bounds)])
inland=land.simplify(.035).buffer(-.24).simplify(.035)
def lines(g,tol=.04,short=1.4):
    out=[]
    for part in sg.get_parts(g):
        if part.geom_type!='LineString' or part.length<short:continue
        out.append([[round(x,4),round(y,4)] for x,y in part.simplify(tol).coords])
    return sorted(out,key=lambda a:-len(a))
# Limit the projection of steppe polities and disputed time windows.
rules={
 'Yuan Dynasty':('yuan',1300,1367),
 'Ming Dynasty':('ming',1375,1643),
 'Northern Yuan':('north',1375,1635),
 'Khalkha Mongols':('khalkha',1636,1687),
 'Later Jin Dynasty':('jin',1619,1643),
 'Dzungar Khanate':('dzungar',1636,1755),
 'Qing Dynasty':('qing',1645,1911),
 'Great Mongol State':('mongol',1912,1918),
 "Mongolian People's Republic":('mpr',1926,1950),
 'Union of Soviet Socialist Republics':('ussr',1922,1950),
 'Russian Empire':('empire',1912,1916),
 'Nguyễn Dynasty':('viet',1803,1883),
 'Lan Xang':('lan',1375,1706)
}
out=[]
def add(key,y0,y1,geom,a,b):
    if y1<y0:return
    # Do not use the database's peninsular campaign polygons as borders.
    cut=box(122.4,30,131.4,43.58)
    if key=='north':cut=box(60,0,160,43.1)
    # Some Cliopatria edges closely trace today's PRC/Mongolia and PRC/Russia
    # lines even before Nerchinsk or Aigun. Omit these instead of shifting them.
    # Keep the northern arc of the Khalkha estimate and the southern
    # Later Jin/Ming contact only once. No new vertices except clip endpoints.
    if key=='khalkha':
        geom=geom.intersection(box(86,50.6,119,58))
    if key=='jin':
        if y0>=1636:
            south=geom.intersection(box(100.55,37,119.45,41.22))
            geom=south if y0<1640 else sg.union_all([south,geom.intersection(box(126.4,43.58,150,60))])
        else:cut=sg.union_all([cut,box(60,0,123.5,41.22)])
    if key=='ming':
        if y0>=1619:cut=sg.union_all([cut,box(119.5,35,128,41.65)])
        if y0>=1632:cut=sg.union_all([cut,box(106,31,114.6,40.3)])
        if y0>=1636:cut=sg.union_all([cut,box(100.55,37,121,45)])
    if key in ('ussr','empire'):
        # North of the Mongolian plateau the adjacent Mongolian outline takes priority.
        cut=sg.union_all([cut,box(86,30,118,65),box(66,56,150,66)])
    if key=='qing':
        if y0<=1695:
            cut=sg.union_all([cut,box(101,40.8,121.85,53.55)])
        if y0<1689:
            cut=sg.union_all([cut,box(118,49.3,126.4,54)])
        cut=sg.union_all([cut,box(117.8,49.3,121.85,53.55) if y0>=1689 else sg.GeometryCollection(),
                          # Do not imply a settled border north of the Uda or at the Amur confluence.
                          box(130.6,52,149,63) if y0>=1689 else sg.GeometryCollection()])
        if 1689<=y0<=1690 or y0>=1858:cut=sg.union_all([cut,box(121,41,149,64)])
    ls=lines(geom.difference(cut))
    if not ls:return
    if out and out[-1][0]==key and out[-1][2]+1==y0 and out[-1][-1]==ls:
        out[-1][2]=y1;out[-1][4]=b
    else:out.append([key,y0,y1,a,b,ls])
items=[]
# The pinned GeoJSON has one feature on each line.
with zipfile.ZipFile(f).open('cliopatria.geojson') as data:
    for line in data:
        if not line.startswith(b'{ "type": "Feature"'):continue
        if not any(n.encode() in line[:160] for n in rules):continue
        obj=json.loads(line.rstrip(b' ,\n\r'));p=obj['properties'];name=p['Name']
        if name not in rules or p['Type']!='POLITY':continue
        key,start,stop=rules[name];a=p['FromYear'];b=p['ToYear']
        if b<start or a>stop:continue
        # Exterior mainland only. Never bridge removed stretches.
        g=max(sg.get_parts(shape(obj['geometry'])),key=lambda poly:poly.area)
        part=g.exterior.intersection(inland)
        items.append((key,max(a,start),min(b,stop),part,a,b))
for key,y0,y1,geom,a,b in sorted(items,key=lambda v:v[:3]):
    if key=='qing':
        for lo,hi in [(1645,1688),(1689,1690),(1691,1857),(1858,1911)]:
            add(key,max(lo,y0),min(hi,y1),geom,a,b)
    else:add(key,y0,y1,geom,a,b)
parallel=lines(LineString([(125,38),(130,38)]).intersection(land),.001,.04)
sakhalin=lines(LineString([(141.5,50),(145,50)]).intersection(land),.001,.04)
assert len(sakhalin)==1 and 1<sg.LineString(sakhalin[0]).length<2.6
def js(x):return json.dumps(x,ensure_ascii=False,separators=(',',':'))
(OUT/'Outlines.js').write_text('// Cliopatria v0.2.2 · Seshat Global History Databank · CC BY 4.0 · https://doi.org/10.5281/zenodo.24518977\n// Regional selection, coastal and uncertainty exclusions, simplification. See tools/frontiers.py.\nwindow.Outlines='+js(out)+';\nwindow.Parallel38='+js(parallel)+';\n',encoding='utf8')
with (OUT/'Outlines.js').open('a',encoding='utf8') as fh:fh.write('window.Parallel50='+js(sakhalin)+';\n')
print(len(out),'records',sorted(set(t[0] for t in out)),len(parallel),'38N segments',sakhalin)
for t in out:
    if t[1]<=1636<=t[2]:print(t[:5],[(l[0],l[-1],len(l)) for l in t[-1]])
