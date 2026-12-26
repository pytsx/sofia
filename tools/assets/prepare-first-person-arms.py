"""Extract genuine skin-bound arm triangles from the pinned humanoid.
No geometry/weights/poses are generated. Existing vertex attributes are
copied byte-for-byte and only the triangle index list is compacted."""
import copy, hashlib, json, pathlib, struct, sys, zipfile
source=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2]);clip_zip=pathlib.Path(sys.argv[3])
assert hashlib.sha256(clip_zip.read_bytes()).hexdigest()=='64ca5ab4a92c9da079c5e88ca509391b0a58a24ccf2a1307b16e2f0fc6b23ffc'
b=source.read_bytes();expected='f0da88ec6d3139546587b1f8a639ffbf4b8c491678e783d29a86b4db0d653c0d'
assert hashlib.sha256(b).hexdigest()==expected
magic,version,length,n,kind=struct.unpack_from('<5I',b)
assert (magic,version,length,kind)==(0x46546c67,2,len(b),0x4e4f534a)
doc=json.loads(b[20:20+n]);blen,bkind=struct.unpack_from('<2I',b,20+n)
assert bkind==0x004e4942 and 28+n+blen==len(b)
buf=bytearray(b[28+n:])
body_id=next(i for i,node in enumerate(doc['nodes']) if node.get('name')=='SuperHero_Male')
body=doc['nodes'][body_id];skin=doc['skins'][body['skin']]
mesh=doc['meshes'][body['mesh']];assert len(mesh['primitives'])==1
primitive=mesh['primitives'][0]
joint_names=[doc['nodes'][i]['name'] for i in skin['joints']]
arms={i for i,name in enumerate(joint_names) if name.startswith(('lowerarm_','hand_','index_','middle_','ring_','pinky_','thumb_'))}
assert len(arms)==44
formats={5121:'B',5123:'H',5125:'I',5126:'f'}
widths={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def rows(index):
    a=doc['accessors'][index];v=doc['bufferViews'][a['bufferView']]
    fmt='<'+formats[a['componentType']]*widths[a['type']];size=struct.calcsize(fmt)
    start=v.get('byteOffset',0)+a.get('byteOffset',0);stride=v.get('byteStride',size)
    assert v['buffer']==0 and start+(a['count']-1)*stride+size<=v.get('byteOffset',0)+v['byteLength']
    return a,v,fmt,[bytes(buf[start+i*stride:start+i*stride+size])for i in range(a['count'])]
_,_,jf,jb=rows(primitive['attributes']['JOINTS_0'])
_,_,wf,wb=rows(primitive['attributes']['WEIGHTS_0'])
_,_,ixf,ib=rows(primitive['indices'])
joints=[struct.unpack(jf,v) for v in jb];weights=[struct.unpack(wf,v) for v in wb];indices=[struct.unpack(ixf,v)[0] for v in ib]
assert len(indices)%3==0
arm_vertex=[sum(w for j,w in zip(js,ws) if j in arms)>=0.5 for js,ws in zip(joints,weights)]
# Require every vertex in a retained face to be majority arm-influenced.
# Only forearms and hands remain; the elbow seam stays outside the camera crop.
triangles=[indices[i:i+3] for i in range(0,len(indices),3) if all(arm_vertex[v] for v in indices[i:i+3])]
used=sorted({i for tri in triangles for i in tri})
assert 500<len(triangles)<len(indices)//3 and len(used)<len(joints)
remap={old:new for new,old in enumerate(used)}
def append_accessor(old_index,items):
    old,v,fmt,_=rows(old_index);a=copy.deepcopy(old)
    raw=b''.join(items);position=len(buf);buf.extend(raw);buf.extend(b'\0'*(-len(buf)%4))
    view={'buffer':0,'byteOffset':position,'byteLength':len(raw)}
    if 'target' in v:view['target']=v['target']
    ix=len(doc['bufferViews']);doc['bufferViews'].append(view)
    a['bufferView']=ix;a['count']=len(items);a.pop('byteOffset',None)
    unpacked=[struct.unpack(fmt,value) for value in items]
    if 'min' in a:a['min']=[min(v[k] for v in unpacked) for k in range(len(unpacked[0]))]
    if 'max' in a:a['max']=[max(v[k] for v in unpacked) for k in range(len(unpacked[0]))]
    i=len(doc['accessors']);doc['accessors'].append(a);return i
attributes={}
for key,index in primitive['attributes'].items():
    _,_,_,original=rows(index)
    attributes[key]=append_accessor(index,[original[i] for i in used])
# Material-only costume treatment on the existing anatomical surface:
# original T-pose wrist |X|≈.70649 and elbow |X|≈.463. No modeled or
# extruded armor is claimed. Retain real fingers and mark subtle trim.
_,_,pf,pb=rows(primitive['attributes']['POSITION'])
position_values=[struct.unpack(pf,v) for v in pb]
groups={'skin':[],'navy':[],'bronze':[]}
for tri in triangles:
    x=sum(abs(position_values[i][0]) for i in tri)/3
    hands=sum(sum(w for j,w in zip(joints[i],weights[i]) if joint_names[j].startswith(('hand_','index_','middle_','ring_','pinky_','thumb_'))) for i in tri)/3
    group='skin' if x>=.695 or hands>.8 else 'bronze' if .645<=x<.675 or .477<=x<.5 else 'navy'
    groups[group].extend(struct.pack(ixf,remap[old]) for old in tri)
material_specs={
    'skin':([.20,.10,.065,1],0,.66),
    'navy':([.012,.026,.066,1],0,.58),
    'bronze':([.50,.25,.065,1],.74,.37),
}
primitives=[]
for name,items in groups.items():
    assert items
    color,metal,rough=material_specs[name]
    material=len(doc['materials'])
    doc['materials'].append({'name':'Arms_'+name,'doubleSided':True,'pbrMetallicRoughness':{'baseColorFactor':color,'metallicFactor':metal,'roughnessFactor':rough}})
    primitives.append({'mode':4,'attributes':attributes,'indices':append_accessor(primitive['indices'],items),'material':material})

# Detach all other mesh nodes from the scene while preserving their original
# node indexes, so the skin and animation targets are identical to humanoid.
for node in doc['nodes']:
    if 'mesh' in node:
        node.pop('mesh',None);node.pop('skin',None)
mesh_idx=len(doc['meshes']);doc['meshes'].append({'name':'OriginalHumanoidArms','primitives':primitives})
body['mesh']=mesh_idx;body['skin']=2
# Hold the genuine initial combat guard pose of the source jab clip.
# No jab playback, new motion or retargeting: two identical original first
# samples make a one-second held pose compatible with native animation APIs.
z=zipfile.ZipFile(clip_zip)
clip_bytes=z.read('GLB/Punch_jab_left_2.glb')
cm,cv,cl,cn,ct=struct.unpack_from('<5I',clip_bytes)
assert (cm,cv,cl,ct)==(0x46546c67,2,len(clip_bytes),0x4e4f534a)
clip_doc=json.loads(clip_bytes[20:20+cn]);cb=clip_bytes[28+cn:]
clip=clip_doc['animations'][0];assert len(clip['channels'])==67
base_names={node['name']:i for i,node in enumerate(doc['nodes'])}
base_parents={doc['nodes'][c]['name']:node['name'] for node in doc['nodes'] for c in node.get('children',[])}
clip_parents={clip_doc['nodes'][c]['name']:node['name'] for node in clip_doc['nodes'] for c in node.get('children',[])}
def blob_accessor(raw,type_,count,min_=None,max_=None):
    offset=len(buf);buf.extend(raw);buf.extend(b'\0'*(-len(buf)%4))
    view=len(doc['bufferViews']);doc['bufferViews'].append({'buffer':0,'byteOffset':offset,'byteLength':len(raw)})
    acc={'bufferView':view,'componentType':5126,'count':count,'type':type_}
    if min_ is not None:acc['min']=min_
    if max_ is not None:acc['max']=max_
    i=len(doc['accessors']);doc['accessors'].append(acc);return i
times=blob_accessor(struct.pack('<2f',0,1),'SCALAR',2,[0],[1])
guard={'name':'Guard','samplers':[],'channels':[],'extras':{'source':'GLB/Punch_jab_left_2.glb','operation':'hold-original-first-pose'}}
rotation_count=0
for channel in clip['channels']:
    target=clip_doc['nodes'][channel['target']['node']];name=target['name'];path=channel['target']['path']
    assert name in joint_names and clip_parents[name]==base_parents[name]
    if path=='rotation':rotation_count+=1
    else:assert name=='pelvis' and path=='translation'
    samp=clip['samplers'][channel['sampler']];a=clip_doc['accessors'][samp['output']];view=clip_doc['bufferViews'][a['bufferView']]
    assert a['componentType']==5126 and a['type']==('VEC4' if path=='rotation' else 'VEC3')
    size=4*widths[a['type']];start=view.get('byteOffset',0)+a.get('byteOffset',0)
    first=cb[start:start+size];assert len(first)==size
    output=blob_accessor(first+first,a['type'],2)
    i=len(guard['samplers']);guard['samplers'].append({'input':times,'output':output,'interpolation':'LINEAR'})
    guard['channels'].append({'sampler':i,'target':{'node':base_names[name],'path':path}})
assert rotation_count==66
doc['animations'].append(guard)
doc['buffers'][0]['byteLength']=len(buf)
raw=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode();raw+=b' '*(-len(raw)%4)
result=struct.pack('<5I',0x46546c67,2,28+len(raw)+len(buf),len(raw),0x4e4f534a)+raw+struct.pack('<2I',len(buf),0x004e4942)+buf
if out.exists():assert out.read_bytes()==result
else:out.write_bytes(result)
print(json.dumps({'sha256':hashlib.sha256(result).hexdigest(),'vertices':len(used),'triangles':len(triangles),'materials':{k:len(v)//3 for k,v in groups.items()},'skinJoints':len(joint_names),'animations':[a['name'] for a in doc['animations']]}))
