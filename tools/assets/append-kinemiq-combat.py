"""Append pinned source clips to both exact original Sofia GLBs. No retargeting."""
import copy, hashlib, json, pathlib, struct, sys, zipfile

archive, source, out = map(pathlib.Path, sys.argv[1:])
sha=lambda b:hashlib.sha256(b).hexdigest()
assert sha(archive.read_bytes())=='64ca5ab4a92c9da079c5e88ca509391b0a58a24ccf2a1307b16e2f0fc6b23ffc'
original=source.read_bytes()
assert sha(original) in ('f0da88ec6d3139546587b1f8a639ffbf4b8c491678e783d29a86b4db0d653c0d','5c342d8bf84b19b35ce8ca593db80be90c1974dde8e2ff84ba3fd7eb50befeda')
def parse(b):
    magic,version,length,n,kind=struct.unpack_from('<5I',b)
    assert (magic,version,length,kind)==(0x46546c67,2,len(b),0x4e4f534a)
    doc=json.loads(b[20:20+n]);size,kind=struct.unpack_from('<2I',b,20+n)
    assert kind==0x004e4942 and 28+n+size==len(b)
    return doc,bytearray(b[28+n:])
def names(doc):
    result={n['name']:i for i,n in enumerate(doc['nodes'])}
    assert len(result)==len(doc['nodes'])
    return result
def parents(doc):
    return {doc['nodes'][i]['name']:n['name'] for n in doc['nodes'] for i in n.get('children',[])}
base,bin_data=parse(original)
bn,bp=names(base),parents(base)
bones={base['nodes'][i]['name'] for i in base['skins'][0]['joints']}
assert len(bones)==66
z=zipfile.ZipFile(archive)
for label,source_name in [
    ('SwordIdle','Idle_with_a_sword'),('SwordSlash','Sword_slash'),
    ('SwordBlock','Block_with_the_sword'),('CastReach','Punch_cross_right_2'),
    ('CastSweep','Punch_jab_left_2')]:
    path='GLB/'+source_name+'.glb'
    src,buf=parse(z.read(path));sn,sp=names(src),parents(src)
    assert len(src['animations'])==1 and not src.get('meshes') and not src.get('skins')
    for bone in bones:
        a,c=src['nodes'][sn[bone]],base['nodes'][bn[bone]]
        assert sp[bone]==bp[bone]
        if bone!='pelvis':assert a.get('translation',[0,0,0])==c.get('translation',[0,0,0])
        assert max(abs(x-y) for x,y in zip(a.get('scale',[1,1,1]),c.get('scale',[1,1,1])))<1e-5
    clip=copy.deepcopy(src['animations'][0]);clip['name']=label
    clip['extras']={'source':path,'operation':'in-place horizontal pelvis; original rotations and timing'}
    rotations=set();translations=[]
    for channel in clip['channels']:
        node=src['nodes'][channel['target']['node']]['name'];kind=channel['target']['path']
        assert node in bones
        if kind=='rotation':rotations.add(node)
        else:assert node=='pelvis' and kind=='translation';translations.append(channel)
        channel['target']['node']=bn[node]
    assert rotations==bones and len(translations)==1
    # Controller owns all horizontal movement. Keep authored pelvis Z bob,
    # preserve lateral sway, remove only net horizontal displacement as for gait.
    s=clip['samplers'][translations[0]['sampler']]
    assert s.get('interpolation','LINEAR')=='LINEAR'
    def samples(index,width):
        a=src['accessors'][index];v=src['bufferViews'][a['bufferView']]
        assert a['componentType']==5126 and v['buffer']==0
        start=v.get('byteOffset',0)+a.get('byteOffset',0);stride=v.get('byteStride',width*4)
        return a,start,stride,[struct.unpack_from('<'+'f'*width,buf,start+i*stride) for i in range(a['count'])]
    _,_,_,times=samples(s['input'],1);a,start,stride,values=samples(s['output'],3)
    duration=times[-1][0]-times[0][0];assert duration>0
    delta=[values[-1][k]-values[0][k] for k in range(2)]
    for i,(t,v) in enumerate(zip(times,values)):
        f=(t[0]-times[0][0])/duration
        struct.pack_into('<3f',buf,start+i*stride,v[0]-delta[0]*f,v[1]-delta[1]*f,v[2])
    _,_,_,corrected=samples(s['output'],3)
    assert all(v[2]==c[2] for v,c in zip(values,corrected))
    a['min']=[min(v[k] for v in corrected) for k in range(3)]
    a['max']=[max(v[k] for v in corrected) for k in range(3)]
    bo=len(bin_data);vo=len(base['bufferViews']);ao=len(base['accessors'])
    for v in src['bufferViews']:
        v=copy.deepcopy(v);assert v['buffer']==0;v['byteOffset']=v.get('byteOffset',0)+bo;base['bufferViews'].append(v)
    for acc in src['accessors']:
        acc=copy.deepcopy(acc);assert 'sparse' not in acc;acc['bufferView']+=vo;base['accessors'].append(acc)
    for sampler in clip['samplers']:sampler['input']+=ao;sampler['output']+=ao
    base['animations'].append(clip);bin_data.extend(buf);bin_data.extend(b'\0'*(-len(bin_data)%4))
base['buffers'][0]['byteLength']=len(bin_data)
raw=json.dumps(base,separators=(',',':'),ensure_ascii=False).encode();raw+=b' '*(-len(raw)%4)
result=struct.pack('<5I',0x46546c67,2,28+len(raw)+len(bin_data),len(raw),0x4e4f534a)+raw+struct.pack('<2I',len(bin_data),0x004e4942)+bin_data
if out.exists():assert out.read_bytes()==result
else:out.write_bytes(result)
print(out.name,sha(result),len(result))
