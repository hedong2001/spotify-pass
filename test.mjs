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
assert.equal(rules[0].url, rules[1].url)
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
const script = new vm.Script(execFileSync('curl',['-fsSL',rules[0].url],{encoding:'utf8'}))
for (const [i,path] of cases.slice(0,7).entries()) {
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
