"""Build standalone data scripts. Coordinates use GeoJSON longitude, latitude order."""
from inputs import WATER as p, water_urls as ids, OUT as out, CACHE
import json,shapefile as shp,shapely as sg,math,sys,os
from shapely.ops import substring
from shapely.geometry import shape,box,LineString,Point
from pathlib import Path
os.chdir(CACHE)
def url(link):return link
bounds=[44,-2,180,79]
crop=box(*bounds)
def shapes(name,extent=bounds):
    r=shp.Reader(name+'.zip',encodingErrors='replace')
    for f in r.iterShapeRecords(bbox=extent):
        if not f.shape.shapeType:continue
        a={k.lower():v for k,v in f.record.as_dict().items()}
        yield a,shape(f.shape.__geo_interface__)
def rounded(l,precision=4):
    return [[round(x,precision),round(y,precision)] for x,y,*_ in l]
def put(name,d):
    (out/(name+'.js')).write_text('window.'+name+' = '+json.dumps(d,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf8')
    print(name,int((out/(name+'.js')).stat().st_size/1024),'KB',flush=True)
def geolines(g,eps=0.0035,minimum=0):
    result=[]
    for q in sg.get_parts(g.simplify(eps,preserve_topology=False) if eps else g):
        if q.geom_type=='Polygon' and q.area>=minimum:
            result.extend([rounded(q.exterior.coords)])
            for ring in q.interiors:result.append(rounded(ring.coords))
        elif q.geom_type=='LineString' and q.length>.003:result.append(rounded(q.coords))
    return result
def alias(a,m):
    return list(dict.fromkeys([str(a[k]).strip() for k in ('name_en','name','nameascii','name_zh','name_zht','name_ru','name_ko','name_ja') if a.get(k) and a[k]!=m]))
def obj(a,xy,typ,name='',rank=None):
    n=name or a.get('name_zh') or a.get('name_en') or a.get('name') or ''
    return dict(n=n,k=typ,p=[round(x,4) for x in xy],a=alias(a,n),r=int(a.get('scalerank') or 0) if rank==None else rank)
def water():
    ne={}
    for a,g in shapes('rl'):
        n=a['name']
        for l in sg.get_parts(g):ne[n,len(l.coords)]=l
    def osm(i):return json.load(open(p/(i+'.geojson')))['coordinates'][0]
    def trim(key,v,start=0):
        g=ne[key];u=g.project(Point(v))
        assert g.distance(Point(v))<.04
        return list(substring(g,start,u).coords)
    def snap(key,v):
        a=list(ne[key].coords); a[-1]=v;return a
    def mouth(coords,stream):
        g=LineString(stream);e=Point(coords[-1])
        if g.distance(e)<.04:coords[-1]=g.interpolate(g.project(e)).coords[0]
        return coords
    # Use only matched hydrological reaches. Incorrectly named lower Nen and historical Liao are excluded.
    song=trim(('Songhua',278),osm('song')[0],-0.000001)
    song[0]=osm('nen')[-1]
    song+=osm('song')
    song=mouth(song,osm('amur'))
    second=trim(('Di’er Songhua',76),osm('er')[-1])[::-1]+list(ne['Di’er Songhua',20].coords)[1:]+list(ne['Di’er Songhua',174].coords)[::-1][1:]
    second[0]=osm('er')[-1];second[-1]=song[0]
    tum=trim(('Tumen',199),osm('tumen3')[0])+osm('tumen3')+osm('tumen2')[1:]+osm('tumen')[1:]
    uss=mouth(list(ne['Ussuri',141].coords)+list(ne['Ussuri',203].coords),osm('amur'))
    arg=snap(('Argun’',316),osm('shilka')[-1])
    lines={'song':song,'second':second,'tumen':tum,'ussuri':uss,'arg':arg}
    meta=[
    ('amur','黑龙江',0,'阿穆尔河|Амур|Amur|Heilong Jiang|黑龍江'),
    ('song','松花江',1,'松花江干流|Songhua|Sungari|Сунгари'),
    ('second','第二松花江',3,'松花江南源|Second Songhua|Di’er Songhua'),
    ('nen','嫩江',2,'Nen|Nön|Nonni|Нэньцзян|松花江北源'),
    ('ussuri','乌苏里江',2,'Ussuri|Уссури|乌苏里河|烏蘇里江'),
    ('zeya','结雅河',3,'精奇里江|Зея|Zeya|结雅江'),
    ('yalu','鸭绿江',2,'압록강|Yalu|Amnok|鴨綠江'),
    ('tumen','图们江',3,'图门江|豆满江|두만강|Tumen|Туманная|圖們江'),
    ('liao','辽河',3,'Liao|双台子河|遼河'),
    ('xiliao','西辽河',4,'Xiliao|West Liao'),('dongliao','东辽河',5,'Dongliao|East Liao'),
    ('mudan','牡丹江',5,'Mudan|忽汗河'),('er','二道松花江',6,'Erdao Songhua'),('erba','二道白河',7,'Erdao Baihe'),
    ('tou','头道松花江',6,'Toudao Songhua'),('hulan','呼兰河',6,'Hulan'),
    ('shilka','石勒喀河',3,'石尔喀河|Шилка|Shilka'),('arg','额尔古纳河',3,'Аргунь|Argun|额尔古纳'),
    ('onon','鄂嫩河',5,'斡难河|Онон|Onon'),('daliao','大辽河',6,'Daliao'),('taizi','太子河',6,'Taizi'),
    ('suzi','苏子河',6,'Suzi'),('hun','浑河',5,'Hun River'),('hunjiang','浑江',6,'Hunjiang'),
    ('huma','呼玛河',6,'Huma'),('bureya','布列亚河',4,'Бурея|Bureya|牛满江'),
    ('gan','甘河',6,'Gan'),('muling','穆棱河',6,'Muling'),('tao','洮儿河',6,'Taoer'),
    ('lalin','拉林河',6,'Lalin'),('huifa','辉发河',6,'Huifa'),('naoli','挠力河',6,'Naoli'),('gaya','嘎呀河',6,'Gaya')]
    focused=[]
    for i,n,r,alts in meta:
        coords=lines[i] if i in lines else osm(i)
        if i in ['hulan','lalin','mudan']:coords=mouth(coords,song)
        if i=='huifa':coords=mouth(coords,second)
        if i in ['muling','naoli']:coords=mouth(coords,uss)
        g=LineString(coords)
        rec=obj({},g.interpolate(.5,normalized=True).coords[0],'river',n,r)
        rec.update(id=i,a=alts.split('|'),l=[rounded(g.simplify(.0009).coords,5)],src= 'both' if i in ['song','tumen','arg','second','ussuri'] else 'osm')
        if i in ids:rec['url']=url(ids[i])
        if i=='tumen':rec['extra']=[url(ids[k]) for k in ['tumen2','tumen3']]
        focused.append(rec)
        print(n,len(coords),len(rec['l'][0]),rec['l'][0][0],rec['l'][0][-1])
    put('Hydro',focused)
    return focused
def physical():
    # Natural Earth also supplies generalised background beyond the DEM.
    lands=[]
    for a,g in shapes('land',[-180,-65,180,85]):
        for q in sg.get_parts(g):
            if q.area<.00012:continue
            x,y,b,t=q.bounds
            inside=x<180 and b>43 and t>-4
            lands+=geolines(q,.003 if inside else .06,.00008 if inside else .09)
    put('Coasts',lands)
    byName={}
    ignore={'Amur','Heilong Jiang','Zeya','Shilka','Argun’','Onon','Ussuri','Muling','Songhua','Di’er Songhua','Nen','Erdao','Tao’er','Liao','Xiliao','Tumen','Yalu','Nanweng'}
    correction={'Hailar':'海拉尔河','Mae Klong':'湄功河','Nakdong':'洛东江','Vitim':'维季姆河','Ingoda':'音果达河','Han':'汉江','Lancang':'澜沧江','Song’acha':'松阿察河','Amgun’':'阿姆贡河','Olëkma':'奥廖克马河','Yangtze':'长江','Chang Jiang':'长江','Huang':'黄河','Tura':'图拉河','Selenga':'色楞格河'}
    for a,g in shapes('rl'):
        n=a['name']
        if n in ignore:continue
        m=correction.get(n,a['name_zh'] or n or '')
        if n=='Han' and g.centroid.x>123:m='汉江（朝鲜半岛）'
        key=(m or 'unnamed'+str(a['ne_id']),a['rivernum'] if m not in ('长江','黄河') else 0)
        if key not in byName:byName[key]=obj(a,g.centroid.coords[0],'river',m);byName[key]['l']=[]
        rec=byName[key]
        if n=='Hailar':rec['a']=['Hailar','海拉尔']
        rec['l']+=geolines(g.intersection(crop),0)
    for rec in byName.values():
        if rec['l']:
            longest=LineString(max(rec['l'],key=len))
            rec['p']=rounded(longest.interpolate(.5,normalized=True).coords)[0]
    res=[i for i in byName.values() if i['l']]
    zones={'Range/mtn':'mountain','Plateau':'upland','Basin':'basin','Lowland':'plain','Plain':'plain','Desert':'desert','Steppe':'steppe','Island group':'isle','Island':'isle','Peninsula':'isle','sea':'sea','strait':'strait','ocean':'sea','bay':'sea','gulf':'sea','channel':'strait'}
    for f in ['lakes','geography_regions_polys','geography_marine_polys']:
        for a,g in shapes(f):
            t='lake' if f=='lakes' else zones.get(a['featurecla'])
            if not t or (not a['name_zh'] and not a['name_en'] and t!='lake'):continue
            point=sorted(sg.get_parts(g),key=lambda w:-w.area)[0].representative_point()
            if not crop.contains(point):continue
            rec=obj(a,point.coords[0],t)
            if t=='lake':
                rec['l']=geolines(g,.0018,.00003)
                if not rec['l']:continue
            if t in ['mountain','plain','basin','upland','desert','steppe'] and g.area>.1:
                rec['labelArea']=geolines(g,.04)
            if t in ['mountain','plain','basin','upland','desert','steppe','sea','isle']:rec['bbox']=[round(c,2) for c in g.bounds]
            rec['n']={'大漠':'戈壁沙漠','锡霍特山脉':'锡霍特山脉','中央平原':'恒河平原','中西伯利亞高原':'中西伯利亚高原','臺灣島':'台湾岛','上揚斯克山脈':'上扬斯克山脉','蒙古高原':'蒙古高原','日本列島':'日本列岛','琉球群島':'琉球群岛'}.get(rec['n'],rec['n'])
            res.append(rec)
    put('Physical',res)
    print('Physical count',len(res))
def modern():
    # Preserve land/control/dispute distinctions. Water indicators and display
    # overlays in the admin-0 file are not land borders.
    ls=[[],[],[]]
    meta=[[],[],[]]
    for a,g in shapes('admin_0_boundary_lines_land'):
        if not g.intersects(crop) or a['type']!='Land':continue
        kind=a['featurecla'].split()[0]
        left,right=a['adm0_left'],a['adm0_right']
        if kind in ('Overlay','Lease') or left==right:continue
        group=0 if kind=='International' else 2
        if {'Macau','Hong Kong S.A.R.'}&{left,right}:group=1
        # Merge touching fragments from the same record before simplification.
        for line in geolines(sg.line_merge(g.intersection(crop)),.0038):
            ls[group].append(line)
            if group!=1:meta[group].append([left,right,kind])
    for a,g in shapes('admin_1_states_provinces_lines'):
        if g.intersects(crop):ls[1]+=geolines(sg.line_merge(g.intersection(crop)),.006)
    put('Boundaries',ls)
    with (out/'Boundaries.js').open('a',encoding='utf8') as fh:
        fh.write('window.BoundaryNames='+json.dumps(meta,ensure_ascii=False,separators=(',',':'))+';\n')
    places=[]
    for k,t in [('populated_places','city'),('admin_1_states_provinces','province')]:
        for a,g in shapes(k):
            lon,lat=a.get('longitude'),a.get('latitude')
            if lon is None or lat is None or not crop.contains(Point(lon,lat)):continue
            if t=='city' and a['name'] in ['Pyongsan','Jinxi']:continue
            if a['adm0_a3'] not in ('RUS','CHN','TWN','PRK','KOR','MNG','JPN','KAZ','KGZ','TJK','UZB','TKM','VNM','LAO','THA','KHM','MMR','NPL','BTN','HKG','MAC','PHL','IND','MYS','PAK','AFG','IDN','SGP','BGD','BRN','IRN') and a['scalerank']>4:continue
            if t=='province' and not a.get('name_zh') and not a.get('name'):continue
            rec=obj(a,[lon,lat],t)
            if not rec['n']:continue
            rec['iso']=a.get('iso_a2','')
            if t=='city' and a.get('adm0cap'):rec['cap']=1
            places.append(rec)
    print('Places',len(places))
    put('Localities',places)
if __name__=='__main__':
 for func in [water,physical,modern]:
    if len(sys.argv)==1 or func.__name__ in sys.argv:func()
