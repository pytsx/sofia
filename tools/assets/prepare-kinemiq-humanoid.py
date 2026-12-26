"""Deterministic same-skeleton GLB join, no retargeting or generated pose data."""
import copy, hashlib, json, pathlib, struct, sys, zipfile
from math import isfinite
ZIP_SHA='64ca5ab4a92c9da079c5e88ca509391b0a58a24ccf2a1307b16e2f0fc6b23ffc'
zip_path=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2])
assert hashlib.sha256(zip_path.read_bytes()).hexdigest()==ZIP_SHA
z=zipfile.ZipFile(zip_path)
def parse(name):
    data=z.read(name)
    magic,version,length,n,kind=struct.unpack_from('<5I',data)
    assert (magic,version,length,kind)==(0x46546c67,2,len(data),0x4e4f534a)
    doc=json.loads(data[20:20+n]); size,kind=struct.unpack_from('<2I',data,20+n)
    assert kind==0x004e4942 and 28+n+size==len(data)
    return doc,bytearray(data[28+n:])
def names(doc):
    result={node['name']:i for i,node in enumerate(doc['nodes'])}
    assert len(result)==len(doc['nodes'])
    return result
def parents(doc):
    return {doc['nodes'][idx]['name']:node['name'] for node in doc['nodes'] for idx in node.get('children',[])}
def data_at(doc,buffer,index,width):
    a=doc['accessors'][index];v=doc['bufferViews'][a['bufferView']]
    assert a['componentType']==5126 and v['buffer']==0
    start=v.get('byteOffset',0)+a.get('byteOffset',0);stride=v.get('byteStride',width*4)
    assert stride>=width*4 and start+(a['count']-1)*stride+width*4<=v.get('byteOffset',0)+v['byteLength']
    vals=[struct.unpack_from('<'+'f'*width,buffer,start+i*stride) for i in range(a['count'])]
    assert all(isfinite(v) for a in vals for v in a)
    return a,start,stride,vals
base,bin_data=parse('KinemIQ_Mannequin.glb')
base_names=names(base);base_parents=parents(base)
skin_names={base['nodes'][i]['name'] for i in base['skins'][0]['joints']}
assert len(skin_names)==66 and all(set(s['joints'])==set(base['skins'][0]['joints']) for s in base['skins'])
# All authored meshes, bind matrices, skin weights, normals, material data and
# original idle bytes remain untouched. Replace only animation descriptors.
base['animations']=[]
meta=[]
for label,filename in [('Idle','GLB/Idle_relaxed.glb'),('Walk','GLB/Walk_forwards.glb'),('Run','GLB/Run_jog_forwards.glb')]:
    doc,buf=parse(filename);sn=names(doc);sp=parents(doc)
    assert not doc.get('meshes') and not doc.get('skins') and len(doc['animations'])==1
    assert skin_names<=set(sn)
    for bone in skin_names:
        a,c=doc['nodes'][sn[bone]],base['nodes'][base_names[bone]]
        assert sp[bone]==base_parents[bone]
        # Translation and scale of all bones are byte-equivalent rest
        # lengths; pelvis translation is the animated root-motion exception.
        if bone!='pelvis':assert a.get('translation',[0,0,0])==c.get('translation',[0,0,0])
        assert max(abs(x-y) for x,y in zip(a.get('scale',[1,1,1]),c.get('scale',[1,1,1])))<1e-5
    clip=copy.deepcopy(doc['animations'][0]);clip['name']=label
    rotations=set();translation=[]
    for channel in clip['channels']:
        node=doc['nodes'][channel['target']['node']]['name']
        assert node in skin_names
        path=channel['target']['path']
        if path=='rotation': rotations.add(node)
        else: assert node=='pelvis' and path=='translation';translation.append(channel)
        channel['target']['node']=base_names[node]
    assert rotations==skin_names and len(translation)==1
    s=clip['samplers'][translation[0]['sampler']]
    assert s.get('interpolation','LINEAR')=='LINEAR'
    _,_,_,time=data_at(doc,buf,s['input'],1)
    a,start,stride,values=data_at(doc,buf,s['output'],3)
    assert len(time)==len(values) and len(values)>1
    duration=time[-1][0]-time[0][0];assert duration>0
    delta=[values[-1][k]-values[0][k] for k in range(2)]
    # Rig root rotates local Z-up to glTF Y-up; pelvis local X/Y are the
    # horizontal plane. Remove only linear cycle displacement. Preserve
    # horizontal sway, exact local Z bob and all 66 authored rotations.
    if label!='Idle':
        for i,(t,v) in enumerate(zip(time,values)):
            f=(t[0]-time[0][0])/duration
            struct.pack_into('<3f',buf,start+i*stride,v[0]-delta[0]*f,v[1]-delta[1]*f,v[2])
        _,_,_,corrected=data_at(doc,buf,s['output'],3)
        assert all(abs(corrected[-1][k]-corrected[0][k])<1e-6 for k in (0,1))
        assert all(v[2]==c[2] for v,c in zip(values,corrected))
        a['min']=[min(v[k] for v in corrected) for k in range(3)]
        a['max']=[max(v[k] for v in corrected) for k in range(3)]
    # Append exact clip bytes (except explicit pelvis correction). Rebase
    # indices; no hierarchy, rotations, timing or skin data reconstruction.
    bo=len(bin_data);assert bo%4==0
    vo=len(base['bufferViews']);ao=len(base['accessors'])
    for v in doc['bufferViews']:
        v=copy.deepcopy(v);assert v['buffer']==0;v['byteOffset']=v.get('byteOffset',0)+bo;base['bufferViews'].append(v)
    for acc in doc['accessors']:
        acc=copy.deepcopy(acc);assert 'sparse' not in acc;acc['bufferView']+=vo;base['accessors'].append(acc)
    for sampler in clip['samplers']:
        sampler['input']+=ao;sampler['output']+=ao
    base['animations'].append(clip)
    bin_data.extend(buf);bin_data.extend(b'\0'*(-len(bin_data)%4))
    meta.append({'name':label,'source':filename,'duration':duration,'horizontalSourceTravel':delta,'channels':len(clip['channels'])})
base['buffers'][0]['byteLength']=len(bin_data)
raw=json.dumps(base,separators=(',',':'),ensure_ascii=False).encode();raw+=b' '*(-len(raw)%4)
result=struct.pack('<5I',0x46546c67,2,28+len(raw)+len(bin_data),len(raw),0x4e4f534a)+raw+struct.pack('<2I',len(bin_data),0x004e4942)+bin_data
if out.exists(): assert out.read_bytes()==result
else:out.write_bytes(result)
print(json.dumps({'outputSHA256':hashlib.sha256(result).hexdigest(),'bytes':len(result),'animations':meta}))
