import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import vm from 'node:vm'

const load = file => JSON.parse(execFileSync('ruby', ['-ryaml','-rjson','-e',
  'puts JSON.generate(YAML.safe_load(File.read(ARGV.first)))', file]))
const ads = load('Spotify.stoverride')
const lyrics = load('Spotify-Lyrics.stoverride')
const rules = [ads, lyrics].map(config => {
  const [rule] = config.http.script
  assert(rule['binary-mode'] && rule['require-body'] && rule.type === 'response')
  rule.url = config['script-providers'][rule.name].url
  return rule
})
assert.ok(new URL(rules[1].url).pathname.endsWith('/scripts/lyrics.js'))
const block = ads.http['url-rewrite'][0].split(' ')[0]
const patterns = [...rules.map(r => r.match),block].map(p => new RegExp(p))
const origin = 'https://spclient.wg.spotify.com/'
const cases = ['casita/v1/home/default','browsita/v1/browse',
  'color-lyrics/v2/track/'+'a'.repeat(22),'scrollsita/v1/scroll/spotify:track:test',
  'metadata/4/track/'+'a'.repeat(32),'extended-metadata/v0/extended-metadata','connect-state/v1/devices/test',
  'ads/v1/ads','ad-logic/test','premium-marketing/upsellOffer','v1/ad-on-app-open']
for (const [i,path] of cases.entries()) {
  for (const base of [origin,'https://gew1-spclient.spotify.com:443/']) {
    patterns.forEach((re,j) => assert.equal(re.test(base+path+'?x=1'), j===(i<2?0:i<7?1:2),path))
  }
}
for (const url of [origin+'bootstrap/v1/bootstrap',origin+'nebula/v1/configuration/attributes',
  origin+'track?next=/ads/', 'https://example.org/ads/',origin+'color-lyrics/v2/track/short']) {
  assert(!patterns.some(re=>re.test(url)),url)
}
// Use synthetic payloads only. No Spotify or translation requests.
const raw = execFileSync('curl',['-fsSL',rules[0].url],{encoding:'utf8'})
const script = new vm.Script(raw)
for (const [i,path] of cases.slice(0,2).entries()) {
  const body = new Uint8Array(i===1?12004:0)
  if (i===1) body.set([0x32,0xe1,0x5d])
  const outputs=[]
  script.runInNewContext({$request:{url:origin+path,method:'GET'},$response:{status:i===2?503:200,body},
    $argument:rules[i<2?0:1].argument,$done:x=>outputs.push(x),Uint8Array,console},{timeout:2000})
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(outputs.length,1,path)
  if(i===1) assert.equal(outputs[0].body[0],0x7a)
}
console.log('YAML, URL matching and script smoke tests passed')
const debug = new vm.Script(readFileSync('scripts/lyrics.js','utf8'))
const request = lyrics.http.script.find(r => r.type === 'request')
assert.equal(request.name, rules[1].name)
const capturedShape = 'https://gae2-spclient.spotify.com:443/'
for (const suffix of [cases[2]+'?clientLanguage=en',cases[3]+'?play_context_uri=spotify%3Atrack%3Atest']) {
  const url = capturedShape + suffix
  assert(patterns[1].test(url) && new RegExp(request.match).test(url))
  const logs=[], done=[]
  await debug.runInNewContext({$request:{url},console:{log:x=>logs.push(x)},$done:x=>done.push(x)})
  assert.equal(done.length,1)
  assert.equal(JSON.stringify(done[0]),'{}')
  assert.match(logs.join(' '),/request matched/)
  assert.doesNotMatch(logs.join(' '),/clientLanguage|play_context_uri|aaaaaaaaaaaaaaaaaaaaaa/)
}
assert(!new RegExp(request.match).test(capturedShape + cases[5]))
const cache = new Map()
let downloads = 0
async function check(path, body, status=200, upstream=raw) {
  const logs=[], results=[]
  await debug.runInNewContext({
    $request:{url:origin+path+'?format=json&secret=PRIVATE',method:'GET',headers:{}},
    $response:{body,status,headers:{}},$argument:rules[1].argument,
    $persistentStore:{read:k=>cache.get(k),write:(v,k)=>!!cache.set(k,v)},
    $httpClient:{
      get:({url},cb)=>{
        if(url===rules[0].url){downloads++;cb(null,{status:200},upstream)}
        else cb('PRIVATE',{status:503},'')
      },
      post:(_,cb)=>cb('PRIVATE',{status:503},'')
    },
    console:{log:line=>logs.push(line)}, $done:x=>results.push(x),Uint8Array,setTimeout
  },{timeout:2000})
  assert.equal(results.length,1)
  const out=logs.join('\n')
  assert.match(out,/start status=/)
  assert.doesNotMatch(out,/PRIVATE|aaaaaaaaaaaaaaaaaaaaaa|测试中文数据/)
  return out
}
const sample=Buffer.from(JSON.stringify({lyrics:{lines:[{words:'测试中文数据',startTimeMs:'0'}]}}))
assert.match(await check(cases[2],sample,503),/passthrough/)
assert.equal(downloads,0)
assert.match(await check(cases[2],sample,200,raw.replace('async function runLyrics() {','async function runLyrics() {throw 1;')),/stage=integrity/)
assert.match(await check(cases[2],sample),/rewrite bytes=/)
assert.match(await check(cases[2],Buffer.from('PRIVATE')),/format error/)
for(const path of cases.slice(3,7)) assert.match(await check(path,new Uint8Array()),/passthrough|rewrite bytes=/)
assert.equal(downloads,2)
console.log('Lyrics logging, cache, integrity and fallback tests passed')

// Synthetic Spotify player messages. Keep timestamps, unknown fields and blank
// lines intact even when the preview is a reordered subset of the full lyrics.
function varint(n) {
  const bytes=[]
  while(n>=128) {bytes.push((n&127)|128); n>>>=7}
  return Buffer.from([...bytes,n])
}
function field(n, data) {
  const bytes=Buffer.from(data)
  return Buffer.concat([varint(n*8+2),varint(bytes.length),bytes])
}
function row(n,time,words) {
  return field(n,Buffer.concat([Buffer.from([8]),varint(time),
    words ? field(2,words) : Buffer.alloc(0),Buffer.from([32,1])]))
}
const lines=['First sample','Second sample','First sample','Final sample']
const chinese=['第一条测试','第二条测试','重复的测试','最后一条测试']
const full=lines.map((v,i)=>row(2,1000*i,v))
const nativeAlt=field(9,Buffer.concat([field(1,'zh-Hans'), ...chinese.map(x=>field(2,x))]))
const other=[row(17,3000,'Unmatched text'),row(17,4000,''),field(19,[8,123])]
const input=field(1,Buffer.concat([...full,nativeAlt,row(17,2000,lines[2]),row(17,0,lines[0]),...other]))
const previewLogs=[], output=[]
await debug.runInNewContext({
  $request:{url:capturedShape+cases[2]+'?clientLanguage=en',method:'GET',headers:{}},
  $response:{body:input,status:200,headers:{}},$argument:rules[1].argument,
  $persistentStore:{read:k=>cache.get(k),write:()=>true},
  $httpClient:{get:(_,cb)=>cb('offline'),post:(_,cb)=>cb('offline')},
  console:{log:s=>previewLogs.push(s)},$done:x=>output.push(x),Uint8Array,setTimeout
},{timeout:2000})
assert.equal(output.length,1)
assert.match(previewLogs.join(' '),/preview updated=2\/4/)
const wire=Buffer.from(output[0].body)
for(const i of [0,2]) {
  const bilingual=chinese[i]+'\n'+lines[i]
  assert(wire.includes(row(17,1000*i,bilingual)))
  assert(wire.includes(row(2,1000*i,bilingual)))
}
for(const f of other) assert(wire.includes(f))
assert.doesNotMatch(previewLogs.join(' '),/sample|测试/)
const recent=ads.http.script.find(r=>r.name==='spotify-pass-recent')
const recentURL=capturedShape+'podcast-ap4p/leavebehinds/ads'
const matcher=new RegExp(recent.match)
assert(matcher.test(recentURL+'?v=1'))
assert(!patterns.some(r=>r.test(recentURL)))
assert(!matcher.test(recentURL+'/other'))
assert(!matcher.test('https://example.org/podcast-ap4p/leavebehinds/ads'))
const adScript=new vm.Script(ads['script-providers'][recent.name].payload)
function runRecent(body,status=200,method='POST') {
  const done=[], logs=[]
  adScript.runInNewContext({$request:{method,url:recentURL},
    $response:{status,body,headers:{'Content-Length':'123','content-encoding':'gzip','Content-Type':'application/json'}},
    $done:v=>done.push(v),console:{log:v=>logs.push(v)}},{timeout:1000})
  assert.equal(done.length,1)
  assert.doesNotMatch(logs.join(' '),/PRIVATE/)
  return JSON.parse(JSON.stringify(done[0]))
}
const populated=JSON.stringify({leavebehindAds:[{ad:'PRIVATE'}],requestId:'PRIVATE',other:1})
const filtered=runRecent(populated)
assert.deepEqual(JSON.parse(filtered.body),{leavebehindAds:[],requestId:'PRIVATE',other:1})
assert.deepEqual(filtered.headers,{'Content-Type':'application/json','Cache-Control':'private, no-store'})
for(const body of ['{}','bad json','{"leavebehindAds":[]}', '{"leavebehindAds":null}']) assert.deepEqual(runRecent(body),{})
assert.deepEqual(runRecent(populated,503),{})
assert.deepEqual(runRecent(populated,200,'GET'),{})
console.log('Player preview and recent ads tests passed')

// scrollsita: the same response can pass through both installed overrides.
const player = ads.http.script.find(r=>r.name==='spotify-pass-player')
assert.equal(player.argument,'PlayerAdsOnly=true')
assert.equal(ads['script-providers'][player.name].url,rules[1].url)
const playerURL=capturedShape+'scrollsita/v1/scroll/spotify:track:'+'a'.repeat(22)+'?test=1'
assert(new RegExp(player.match).test(playerURL))
for (const suffix of ['color-lyrics/v2/track/test','scrollsita/v1/scroll/spotify:episode:test','other?next=/scrollsita/v1/scroll/spotify:track:test']) {
  assert(!new RegExp(player.match).test(capturedShape+suffix))
}
const markerCard = marker=>field(36,field(1,field(2,field(4,marker))))
const section = (...data)=>field(1,Buffer.concat([field(23,'key'),...data]))
const recentCard = section(markerCard('leavebehind'))
const lyricCard = section(field(5,field(1,'spotify:track:test')))
const normalCard = section(markerCard('other'))
const unknownCard = section(field(36,[0xff]))
const mixed = section(field(5,[]),markerCard('leavebehind'))
const list = (...data)=>Buffer.concat([field(1,Buffer.concat(data)),field(2,'tail')])
const kept = [lyricCard,normalCard,unknownCard,mixed,section(field(2,'leavebehind'))]
const clean = list(...kept)
const withAds = list(recentCard,...kept,recentCard)
async function play(bytes,argument,status=200) {
  const results=[],logs=[]
  await debug.runInNewContext({
    $request:{url:playerURL,method:'GET'},$response:{body:bytes,status,headers:{}},
    $argument:argument,$persistentStore:{read:k=>cache.get(k),write:()=>true},
    $httpClient:{},console:{log:s=>logs.push(s)},$done:v=>results.push(v),Uint8Array,setTimeout
  },{timeout:2000})
  assert.equal(results.length,1)
  assert.doesNotMatch(logs.join(' '),/error stage|network-error/)
  return results[0].body
}
for(const args of [player.argument,rules[1].argument]) {
  const filtered = await play(withAds,args)
  assert.deepEqual(Buffer.from(filtered),clean)
  assert.equal(await play(filtered,args),undefined)
  assert.equal(await play(withAds,args,503),undefined)
  assert.equal(await play(withAds.subarray(0,-1),args),undefined)
}
assert.equal(await play(list(section(field(30,[]))),player.argument),undefined)
console.log('Recent ad card removal, byte preservation and repeated filtering passed')

const aiConfig = load('Spotify-DeepSeek.stoverride')
assert.equal(aiConfig['script-providers'][request.name].payload,readFileSync('scripts/lyrics.js','utf8'))
const aiCache = new Map(cache)
let calls=0
assert.equal(aiConfig['arguments-version'],1)
const defaults = Object.fromEntries(Object.entries(aiConfig.arguments).map(([k,v])=>[k,v.default]))
let sent
async function aiTest(content, options={enabled:true,key:'PRIVATE',model:'deepseek-v4-pro'}) {
  const values={...defaults,...options}
  const argument=aiConfig.http.script[0].argument.replace(/\$\{args\.(\w+)\|json\}/g,(_,k)=>JSON.stringify(values[k]))
  const logs=[]
  await debug.runInNewContext({
    $request:{url:origin+cases[2],method:'GET',headers:{}},
    $response:{body:field(1,Buffer.concat(full)),status:200,headers:{}},
    $argument:argument,
    $persistentStore:{read:k=>aiCache.get(k),write:(v,k)=>!!aiCache.set(k,v)},
    $httpClient:{get:(_,cb)=>cb('offline'),post:(req,cb)=>{
      if(req.url!=='https://api.deepseek.com/chat/completions') return cb('offline')
      sent=req
      calls++
      cb(null,{status:200},JSON.stringify({choices:[{finish_reason:'stop',message:{content}}]}))
    }},
    console:{log:s=>logs.push(s)},$done:()=>{},Uint8Array,setTimeout
  },{timeout:2000})
  const out=logs.join(' ')
  assert.doesNotMatch(out,/PRIVATE|error stage/)
  return out
}
await aiTest('',{key:'PRIVATE'})
await aiTest('',{enabled:true})
assert.equal(calls,0)
assert.match(await aiTest('{}'),/deepseek fallback/)
assert.match(await aiTest(JSON.stringify({...chinese})),/hit deepseek/)
assert.equal(sent.headers.Authorization,'Bearer PRIVATE')
assert.equal(JSON.parse(sent.body).model,'deepseek-v4-pro')
assert.match(await aiTest(''),/hit cache/)
assert.equal(calls,2)
console.log('DeepSeek fallback, translation and cache passed')
