# Older than the manifests in public/films: cat, raccoon and firewood were placed by hand afterwards. Do not run it over them.
import json,sys
CX=1.12;CZ=-1.82
F=float(sys.argv[1]);D='public/films/'
def load(r):return json.load(open(D+r+'.json'))
def save(r,j): open(D+r+'.json','w').write('{\n "actors": [\n'+',\n'.join('  '+json.dumps(a) for a in j['actors'])+'\n ]\n}\n')
j=load('cottage');a=j['actors'][0];a.update(pos=[-1.3,-0.9,-3.72],size=[1.383,2.045],px=[752,1112],floorRow=1075,column=0.487);a['light']['shadow']=0.4;a['light']['shadowSize']=[1.3,0.5];save('cottage',j)
j=load('hall');L={"exposure":1,"tint":[1,1,1],"shadow":0.5}
j['actors']=[x for x in j['actors'] if x['id'] not in('caretaker','girl')]+[{"id":"caretaker","pos":[3.2,-3.35],"size":[1.389,1.973],"px":[704,1000],"floorRow":947,"column":0.6,"idle":"hall/caretaker-idle.mp4","poster":"hall/caretaker-idle.webp","light":{**L,"exposure":0.95,"shadowSize":[1.1,0.5]},"replaces":["actor-hall-caretaker"],"hides":["broom"],"mutes":["the-tube","the-mascot"]}]
save('hall',j)
j=load('cafe')
j['actors']=[x for x in j['actors'] if x['id'] not in('reader','cat','free-table')]+[
{"id":"reader","pos":[0.5,-4.5],"size":[0.832,1.841],"px":[448,992],"floorRow":950,"column":0.53,"turn":0.15,"idle":"cafe/reader-idle.mp4","poster":"cafe/reader-idle.webp","light":{"exposure":1.05,"tint":[1,0.95,0.88],"shadow":0.5,"shadowSize":[0.6,0.4]},"replaces":["actor-../../cafe/greta"],"hides":["die"]},
{"id":"cat","pos":[1.05,round(F+2.062,3),-4.92],"size":[1.293,2.693],"px":[720,1504],"floorRow":287,"column":0.442,"turn":0,"idle":"cafe/cat-idle.mp4","poster":"cafe/cat-idle.webp","gags":[{"id":"cat-shoves-box","src":"cafe/cat-fall.mp4","weight":3,"cues":["miss","twenty"],"stay":True}],"light":{"exposure":1.15,"tint":[1,0.95,0.88],"shadow":0},"replaces":[],"hides":["shelf-cat","shelf-box"],"mutes":["cat-and-box","lost-die","everybody-stops"]}]
save('cafe',j)
j=load('hall');j['actors'].append({"id":"girl","pos":[-0.8,-4.25],"size":[0.611,1.364],"px":[552, 1232],"floorRow":1171,"column":0.5,"turn":0.25,"idle":"hall/girl-idle.mp4","poster":"hall/girl-idle.webp","light":{**L,"shadowSize":[0.6,0.4]},"replaces":["actor-hall-girl"],"hides":[]});save('hall',j)
j=load('cafe');j['actors'].append({"id":"free-table","pos":[1.72,-2.52],"size":[1.49,1.038],"px":[1240,864],"floorRow":813,"column":0.511,"turn":0.35,"idle":[],"poster":"cafe/table.webp","light":{"exposure":1.2,"tint":[1,0.96,0.9],"shadow":0.55,"shadowSize":[1.6,0.9]},"replaces":[],"hides":["rule-table","rulebook"],"mutes":["rulebook","waiter-stack"]});save('cafe',j)

j=load('cottage');j['actors']=[a for a in j['actors'] if a['id']=='neighbours']+[
{"id":"raccoon","pos":[CX,CZ],"size":[1.572,0.884],"px":[1280,720],"floorRow":600,"column":0.379,"turn":0.2,"idle":[],"poster":"cottage/raccoon.webp","gags":[{"id":"raccoon-cooler","src":"cottage/raccoon.mp4","weight":4,"cues":["miss","twenty"],"stay":True}],"light":{"exposure":1.15,"tint":[1,0.9,0.76],"shadow":0.5,"shadowSize":[1.0,0.6]},"replaces":[],"hides":["cooler-set"],"mutes":["raccoon-cooler","procession"]},
{"id":"firewood","pos":[CX+0.93,CZ+0.42],"size":[0.854,0.714],"px":[1856,1552],"floorRow":1440,"column":0.5,"turn":0.2,"order":0.01,"idle":[],"poster":"cottage/wood.webp","light":{"exposure":1.0,"tint":[1,0.88,0.72],"shadow":0.55,"shadowSize":[1.0,0.6]},"replaces":[],"hides":[]}];save('cottage',j)
j=load('cottage');j['actors']+=[
{"id":"angler","pos":[6.9,-0.882,-9.68],"size":[1.862,1.5],"px":[904,728],"floorRow":684,"column":0.8,"turn":0.1,"idle":"cottage/angler-idle.mp4","poster":"cottage/angler-idle.webp","light":{"exposure":1.25,"tint":[1,0.9,0.76],"shadow":0},"replaces":["actor-lake-angler","actor-lake-boy","actor-lake-swimmer","actor-rolf"],"hides":["rings","rod","rod-line","rod-bob","angler-stool","angler-bucket","heron"],"mutes":["the-catch","cannonball","one-foot","goose-door","canoe","screen-door"]},
{"id":"geese","pos":[12,-1.242,-15.5],"size":[2.27,0.513],"px":[2440,552],"floorRow":490,"column":0.5,"turn":0,"follow":0,"glide":{"by":-25,"seconds":80,"pause":35,"bob":0.012},"idle":[],"poster":"cottage/geese.webp","light":{"exposure":1.1,"tint":[1,0.9,0.76],"shadow":0},"replaces":[],"hides":["beast-goose","beast-goose-low","beast-chick"]}];save('cottage',j)
j=load('kitchen');j['actors']=[a for a in j['actors'] if a['id']=='bakers']+[
{"id":"cat","pos":[-1.2,0.123,-2.66],"size":[0.408,0.487],"px":[416,496],"floorRow":453,"column":0.6,"turn":0.2,"idle":"kitchen/cat-idle.mp4","poster":"kitchen/cat-idle.webp","light":{"exposure":1.05,"tint":[1,0.97,0.9],"shadow":0},"replaces":["actor-opa"],"hides":["kitchen-cat","sparrow"],"mutes":["cat-bird","cat-mug","long-ladder","dance"]}];save('kitchen',j)
j=load('bar');j['actors']=[a for a in j['actors'] if a['id']!='beagle']+[
{"id":"beagle","pos":[1.2,-2.4],"size":[0.474,0.546],"px":[632,728],"floorRow":700,"column":0.4,"turn":0.25,"idle":"bar/beagle-idle.mp4","poster":"bar/beagle-idle.webp","light":{"exposure":1.0,"tint":[1,0.8,0.58],"black":0.04,"shadow":0.6,"shadowSize":[0.5,0.4]},"replaces":[],"hides":["beast-dog","beast-cat"],"mutes":["sausage-thief","goose","mouse"]}];save('bar',j)
