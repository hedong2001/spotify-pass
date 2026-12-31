// No request body, track IDs, query strings or headers in logs or notifications.
try {
  const match = /^https:\/\/[^/]+\/(color-lyrics|scrollsita|connect-state|extended-metadata|metadata)\//.exec($request.url)
  const route = match ? match[1] : 'spclient'
  console.log('[spotify-pass-test] hit ' + route)
  const lyrics = route === 'color-lyrics' || route === 'scrollsita'
  const key = 'spotify-pass-test.lastGeneralNotice'
  const now = Date.now()
  if (lyrics || now - Number($persistentStore.read(key) || 0) >= 30000) {
    $notification.post('Spotify 接口测试', '已命中 ' + route, 'Stash 请求脚本已执行。')
    if (!lyrics) $persistentStore.write(String(now), key)
  }
} catch (_) {
  console.log('[spotify-pass-test] notice or storage unavailable')
} finally {
  $done({})
}
