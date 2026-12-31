import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'

for (const file of ['Spotify-Test.stoverride', 'Spotify-Test-Inline.stoverride']) {
  testProbe(file)
}

function testProbe(file) {
  const config = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e',
    'puts JSON.generate(YAML.safe_load(File.read(ARGV.first)))', file]))
  const [rule] = config.http.script
  assert.equal(rule.type, 'request')
  assert.equal(rule['require-body'] ?? false, false)
  const pattern = new RegExp(rule.match)
  const provider = config['script-providers'][rule.name]
  if (file.includes('Inline')) {
    assert.equal(provider.url, undefined)
    assert.equal(provider.path, undefined)
    assert.ok(provider.payload.trim())
  }
  const script = new vm.Script(provider.payload ??
    readFileSync(new URL(provider.url).pathname.split('/main/')[1], 'utf8'))
  const base = 'https://gae2-spclient.spotify.com:443/'
  for (const url of ['https://accounts.spotify.com/', 'https://spclient.spotify.com.example.org/', 'https://example.org/?next='+base]) {
    assert(!pattern.test(url))
  }
  let now = 50000
  const store = new Map()
  function check(url, route, expected, blocked = false) {
    assert(pattern.test(url))
    const logs = [], notices = [], results = []
    script.runInNewContext({
      $request: Object.freeze({url:url+'?token=PRIVATE'}),
      Date:{now:()=>now},
      $persistentStore:{read:k=>store.get(k),write:(v,k)=>store.set(k,v)},
      $notification:{post:(...args)=>{if(blocked) throw new Error('PRIVATE'); notices.push(args)}},
      console:{log:s=>logs.push(s)}, $done:x=>results.push(x)
    }, {timeout:1000})
    assert.equal(JSON.stringify(results),'[{}]')
    assert.equal(logs[0], '['+rule.name+'] hit '+route)
    assert.equal(notices.length, expected)
    assert(!JSON.stringify([logs,notices]).includes('PRIVATE'))
  }
  check(base+'collection/v2/delta','spclient',1)
  check(base+'connect-state/v1/devices/PRIVATE','connect-state',0)
  check(base+'color-lyrics/v2/track/PRIVATE','color-lyrics',1)
  check('https://spclient.wg.spotify.com/scrollsita/v1/scroll/spotify:track:PRIVATE','scrollsita',1)
  check(base+'color-lyrics/v2/track/PRIVATE','color-lyrics',0,true)
  now+=30000
  check(base+'extended-metadata/v0/extended-metadata','extended-metadata',1)
  console.log(file, 'Probe matching, logging, notification rate and passthrough checks passed')
}
