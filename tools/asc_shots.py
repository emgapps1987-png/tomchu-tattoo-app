# שיבוץ צילומי המסך מספריית הנכסים לגרסה באפ סטור (App Store Connect API)
import os, sys, time, json, urllib.request, urllib.error, jwt
APP='6848720061'; LOCALE='he'
key=open(os.environ['KEY_PATH']).read()
def tok(): return jwt.encode({'iss':os.environ['ASC_ISSUER_ID'],'iat':int(time.time()),'exp':int(time.time())+900,'aud':'appstoreconnect-v1'},key,algorithm='ES256',headers={'kid':os.environ['ASC_KEY_ID']})
def api(method,path,body=None):
    req=urllib.request.Request('https://api.appstoreconnect.apple.com'+path,method=method,data=json.dumps(body).encode() if body else None,headers={'Authorization':'Bearer '+tok(),'Content-Type':'application/json'})
    try:
        with urllib.request.urlopen(req) as r: return json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e:
        print('ERR',method,path,e.code,e.read()[:600].decode()); return None
mode=sys.argv[1] if len(sys.argv)>1 else 'explore'
v=api('GET',f'/v1/apps/{APP}/appStoreVersions?filter[platform]=IOS&limit=5')
for x in v['data']: print('state',x['attributes']['versionString'],x['attributes']['appStoreState'])
if mode=='status': sys.exit(0)
if mode=='setnotes':  # עדכון הערות לבודק בגרסה הנוכחית בלבד
    rd=api('GET',f"/v1/appStoreVersions/{v['data'][0]['id']}/appStoreReviewDetail")
    print('notes',bool(api('PATCH',f"/v1/appStoreReviewDetails/{rd['data']['id']}",{'data':{'type':'appStoreReviewDetails','id':rd['data']['id'],'attributes':{'notes':os.environ['NOTES_CURRENT']}}})))
    sys.exit(0)
if mode=='newversion':  # גרסת עדכון חדשה + "מה חדש" + הערות לבודק
    cur=v['data'][0]
    if cur['attributes']['appStoreState'] not in ('READY_FOR_SALE','READY_FOR_DISTRIBUTION','PREPARE_FOR_SUBMISSION'):
        print('current version is', cur['attributes']['appStoreState'], '- not touching it'); sys.exit(1)
    if cur['attributes']['appStoreState'] != 'PREPARE_FOR_SUBMISSION':
        r=api('POST','/v1/appStoreVersions',{'data':{'type':'appStoreVersions','attributes':{'platform':'IOS','versionString':'1.0.99'},'relationships':{'app':{'data':{'type':'apps','id':APP}}}}})
        cur=r['data']; print('created',cur['id'])
    vid=cur['id']
    locs=api('GET',f'/v1/appStoreVersions/{vid}/appStoreVersionLocalizations')['data']
    for l in locs:
        print('loc',l['attributes']['locale'],bool(api('PATCH',f"/v1/appStoreVersionLocalizations/{l['id']}",{'data':{'type':'appStoreVersionLocalizations','id':l['id'],'attributes':{'whatsNew':os.environ.get('WHATS_NEW','שיפורים ותיקונים')}}})))
    rd=api('GET',f'/v1/appStoreVersions/{vid}/appStoreReviewDetail')
    if rd and rd.get('data'):
        print('old notes:',(rd['data']['attributes'].get('notes') or '')[:400])
        print('notes',bool(api('PATCH',f"/v1/appStoreReviewDetails/{rd['data']['id']}",{'data':{'type':'appStoreReviewDetails','id':rd['data']['id'],'attributes':{'notes':os.environ.get('REVIEW_NOTES','')}}})))
    sys.exit(0)
if mode=='cancel':  # משיכת הבקשה לבדיקה
    subs=api('GET',f'/v1/reviewSubmissions?filter[app]={APP}&filter[platform]=IOS&limit=10')
    for s in subs['data']:
        print('sub',s['id'],s['attributes']['state'])
        if s['attributes']['state'] in ('WAITING_FOR_REVIEW','IN_REVIEW','UNRESOLVED_ISSUES'):
            r=api('PATCH',f"/v1/reviewSubmissions/{s['id']}",{'data':{'type':'reviewSubmissions','id':s['id'],'attributes':{'canceled':True}}}); print('cancel',bool(r))
    sys.exit(0)
if mode=='submit':  # שליחה לבדיקה (רק אחרי אישור)
    ver=v['data'][0]
    s=api('POST','/v1/reviewSubmissions',{'data':{'type':'reviewSubmissions','attributes':{'platform':'IOS'},'relationships':{'app':{'data':{'type':'apps','id':APP}}}}})
    if not s:
        subs=api('GET',f'/v1/reviewSubmissions?filter[app]={APP}&filter[platform]=IOS&filter[state]=READY_FOR_REVIEW')['data']; sid=subs[0]['id']
    else: sid=s['data']['id']
    print('item',bool(api('POST','/v1/reviewSubmissionItems',{'data':{'type':'reviewSubmissionItems','relationships':{'reviewSubmission':{'data':{'type':'reviewSubmissions','id':sid}},'appStoreVersion':{'data':{'type':'appStoreVersions','id':ver['id']}}}}})))
    r=api('PATCH',f'/v1/reviewSubmissions/{sid}',{'data':{'type':'reviewSubmissions','id':sid,'attributes':{'submitted':True}}}); print('submitted',r and r['data']['attributes']['state'])
    sys.exit(0)
if mode=='setbuild':  # שיוך הבילד האחרון לגרסה ועדכון מספר הגרסה
    ver=v['data'][0]
    b=api('GET',f'/v1/builds?filter[app]={APP}&sort=-uploadedDate&limit=1&include=preReleaseVersion')
    bd=b['data'][0]; pv=b['included'][0]['attributes']['version']
    print('build',bd['attributes']['version'],pv,bd['attributes']['processingState'],'ver',ver['attributes']['versionString'],ver['attributes']['appStoreState'])
    if ver['attributes']['versionString']!=pv:
        print('rename',bool(api('PATCH',f"/v1/appStoreVersions/{ver['id']}",{'data':{'type':'appStoreVersions','id':ver['id'],'attributes':{'versionString':pv}}})))
    print('attach',api('PATCH',f"/v1/appStoreVersions/{ver['id']}/relationships/build",{'data':{'type':'builds','id':bd['id']}}) is not None)
    sys.exit(0)
ver=[x for x in v['data'] if x['attributes']['appStoreState'] in ('PREPARE_FOR_SUBMISSION','DEVELOPER_REJECTED','REJECTED')][0]
print('version',ver['attributes']['versionString'],ver['attributes']['appStoreState'])
locs=api('GET',f"/v1/appStoreVersions/{ver['id']}/appStoreVersionLocalizations")['data']
loc=[l for l in locs if l['attributes']['locale'].startswith(LOCALE)][0]; print('loc',loc['attributes']['locale'])
lib=api('GET',f'/v1/apps/{APP}/assetLibrary')['data']; print('library',lib['id'])
imgs=None
for p in [f"/v1/appAssetLibraries/{lib['id']}/images?limit=100",f"/v1/appAssetLibraries/{lib['id']}/appAssetLibraryImages?limit=100"]:
    imgs=api('GET',p)
    if imgs: break
images=[(i['id'],i['attributes'].get('referenceName') or i['attributes'].get('fileName'),i['attributes'].get('state'),i['attributes'].get('specId')) for i in imgs['data']]
for i in images: print('img',i)
ref=api('GET','/v1/appAssetLibraryRefData')
s=json.dumps(ref)
import re
groups=sorted(set(re.findall(r'"((?:IPHONE|IPAD)[A-Z0-9_]*PROFILE)"',s))); print('groups',groups)
if mode!='place': sys.exit(0)
def grp_for(name):
    if name.startswith('ipad-'): return [g for g in groups if 'IPAD' in g and ('13' in g or 'PRO_3RD' in g or 'LARGE' in g)][0]
    if name.startswith('m-'): return [g for g in groups if g.startswith('IPHONE_DYNAMIC_ISLAND') and 'MEDIUM' in g][0]
    return 'IPHONE_DYNAMIC_ISLAND_LARGE_PROFILE'
existing=api('GET',f"/v1/appStoreVersionLocalizations/{loc['id']}/placements?limit=200") or {'data':[]}
print('existing placements',len(existing['data']))
byg={}
for iid,name,state,spec in sorted(images,key=lambda x:x[1] or ''):
    if not name or not name.endswith('.png'): continue
    g=grp_for(name)
    r=api('POST','/v1/appAssetLibraryPlacements',{'data':{'type':'appAssetLibraryPlacements','attributes':{'placementType':'APP_SCREENSHOT','placementGroup':g},'relationships':{'image':{'data':{'type':'appAssetLibraryImages','id':iid}},'appStoreVersionLocalization':{'data':{'type':'appStoreVersionLocalizations','id':loc['id']}}}}})
    if r: byg.setdefault(g,[]).append((name,r['data']['id'])); print('placed',name,g,r['data']['attributes']['state'])
for g,lst in byg.items():
    lst.sort()
    r=api('POST','/v1/appAssetLibraryPlacementOrderingRequests',{'data':{'type':'appAssetLibraryPlacementOrderingRequests','attributes':{'placementGroup':g},'relationships':{'orderedPlacements':{'data':[{'type':'appAssetLibraryPlacements','id':pid} for _,pid in lst]},'appStoreVersionLocalization':{'data':{'type':'appStoreVersionLocalizations','id':loc['id']}}}}})
    print('ordered',g,bool(r))
