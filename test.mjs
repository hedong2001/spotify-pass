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
