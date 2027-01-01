# spotify-pass

广告过滤可与任一歌词覆写同时开启。两种歌词覆写请只选一个。无需替换现有代理配置。

| 复制订阅链接 | 功能 |
| --- | --- |
| [Spotify 广告过滤](https://raw.githubusercontent.com/hedong2001/spotify-pass/main/Spotify.stoverride) | 过滤首页和搜索页部分广告，过滤播放页近期广告卡片和列表，拒绝部分广告请求。无法保证移除音频广告。 |
| [Spotify 双语歌词](https://raw.githubusercontent.com/hedong2001/spotify-pass/main/Spotify-Lyrics.stoverride) | 歌词补全、简体中文翻译及播放页双语歌词预览。默认译文在上，无需百度密钥。 |
| [Spotify 双语歌词（DeepSeek）](https://raw.githubusercontent.com/hedong2001/spotify-pass/main/Spotify-DeepSeek.stoverride) | 支持 Stash 覆写参数，AI 默认关闭。 |

在 DeepSeek 覆写的参数中打开「启用 AI 翻译」，填写 DeepSeek API Key，选择 Flash（默认）或 V4 Pro。请勿将密钥写入订阅链接。已有译文、缓存和网易云人工译文优先。启用后会将待翻译歌词发给 DeepSeek，可能产生 API 费用。关闭开关、留空密钥或 AI 请求失败时使用原翻译流程。日志中 `hit deepseek` 表示采用 AI 译文。更新脚本后运行 `node build-deepseek.mjs` 重新生成内嵌覆写。

## 安装与验证

**先检查 Stash 首页的四个开关，确保「覆写」「改写」「MitM」「脚本」都已开启。** 这些开关也会影响当前配置里的其他规则和脚本，启用前请确认来源可信。订阅文件无法代替你切换首页开关。

如果能看到歌词请求返回 200、脚本资源也已加载，却没有任何脚本日志，优先检查右侧的「改写」和「脚本」。无需为此更换证书或修改 Tunnel 设置。

1. 长按上表链接复制地址，在 Stash 的「覆写」中添加远程覆写，粘贴地址并启用。关闭其他处理相同 Spotify 接口的脚本。
2. 如果 MitM 页面已显示证书受信任且生效，可跳过这一步。仅安装自己设备上由 Stash 生成的 CA。在 iOS 安装描述文件后，前往「设置 → 通用 → 关于本机 → 证书信任设置」开启对应证书的完全信任。
3. 确认脚本资源下载成功，重新启动 Spotify，刷新首页、搜索歌曲或打开一首有歌词的外语歌曲。可在 Stash 日志中检查 spotify-pass-ads 或 spotify-pass-lyrics 是否触发。
4. 如果出现空白页面或播放异常，逐个停用覆写并重启 Spotify 排查。恢复原配置时删除覆写。若不再使用 HTTPS 解密，也可关闭解密并移除对应证书。

## 范围与隐私

- 这两个覆写只添加 Spotify spclient 主机的解密和改写规则，不改代理节点或会员配置，不提供 Premium 权益。
- HTTPS 解密使 Stash 能看到匹配主机的明文流量。歌词模块会处理播放状态和歌曲信息，可能向网易云、LRCLIB 及第三方翻译服务发送歌曲信息或歌词文本。介意时只启用广告过滤。
- 广告覆写直接引用[固定版本的第三方脚本](https://github.com/LOWERTOP/Shadowrocket-First/blob/164becd1a976eb515326e8851a3b4074ee4cb0b4/JS/Spotify.js)。歌词覆写引用固定版本脚本。要切换脚本版本，请更新覆写订阅。首次运行会下载同一上游版本，仅提取歌词函数，用 [js-sha256](https://github.com/emn178/js-sha256) 校验后缓存。每次执行前再次校验，下载或校验失败会保留原响应。
- 在 iOS 的 Stash 5.1.2 上实测，主歌词接口 `color-lyrics` 成功取得译文并返回改写后的 Protobuf 响应。播放页的双语预览已在手机上确认。效果取决于客户端版本、响应格式和外部服务可用性。

## 播放页

更新上表两个订阅并重新打开 Spotify。如果之前用的是带提交编号的固定版订阅，需切换到上表的 main 地址，停用重复的旧版本。已有缓存可能要等下次刷新才会变化。

- **近期广告**。播放页卡片和「显示全部内容」列表来自不同接口。两个覆写共用固定版本的播放页脚本，广告版使用 `PlayerAdsOnly=true`，不请求翻译。脚本在 `scrollsita` 中只按字段 36 内的精确标记 `leavebehind` 识别近期广告，日志为 `removed recent ad card`。广告覆写还会清空 `/podcast-ap4p/leavebehinds/ads` 成功返回的广告列表，保留请求编号和其他字段。`spotify-pass-recent` 的 `removed=N` 表示清空的条目数。0 表示服务端本来就返回了空列表。已有本地卡片或其他来源的广告仍可能显示。
- **歌词预览**。播放页预览和完整歌词在同一条 `color-lyrics` 响应的两个独立字段里。脚本按时间和原文匹配行，复用已经生成的双语文本。未匹配的行和空行保持原样。无需额外的翻译请求。
- 手机回放中，真实播放页从 6 张卡片变为 5 张，保留的卡片内容逐字节不变。非空广告列表使用模拟数据验证。

## 单独测试接口

先暂停其他 Spotify 覆写（包括旧测试版），保持首页四个开关开启，并允许 Stash 发送通知。添加 [Spotify 接口测试（内嵌版）](https://raw.githubusercontent.com/hedong2001/spotify-pass/main/Spotify-Test-Inline.stoverride)，重开 Spotify，换歌并展开歌词。内嵌版使用 [Stash 官方示例中的 payload](https://stash.wiki/script/manage-script)，无需另行下载 JavaScript。

在 `spotify-pass-inline` 日志中，`hit color-lyrics` 表示命中主歌词请求，`hit scrollsita` 表示命中滚动卡片接口。其他日志只能说明相应的 Spotify 请求触发了脚本。前两类请求每次通知，其他请求合计每 30 秒最多通知一次。脚本不读取正文、不改写请求、不翻译。测试后停用它并恢复原覆写。

[旧版远程脚本测试](https://raw.githubusercontent.com/hedong2001/spotify-pass/main/Spotify-Test.stoverride) 保留用于对照，日志名为 `spotify-pass-test`。两个测试版请勿同时启用。运行 `node test-probe.mjs` 可离线测试两版。

## 查看歌词日志

更新原有的 Spotify 双语歌词覆写并确认资源已下载，重新打开 Spotify，换一首外语歌并展开歌词。在 Stash 脚本日志中查找 `spotify-pass-lyrics`。每次脚本调用带有独立短编号，请求和响应编号不同。日志不记录歌词、歌曲 ID、请求地址或密钥。

| 日志 | 含义 |
| --- | --- |
| `request matched` | 主歌词或浮动歌词的请求已命中。请求阶段只记日志，不修改请求。 |
| `color-lyrics … start` | 命中歌词响应。只有 metadata 或 connect-state 时还不能确认歌词请求命中。 |
| `service=edge status=200` | 翻译服务已响应，仍需看是否得到可用译文。 |
| `hit edge (1/1)` 或 `hit cache` | 已取得翻译或命中缓存，括号内为覆盖行数与总行数。 |
| `already target language` | 已是目标语言，跳过翻译。 |
| `preview updated=5/5` | 五行预览已全部同步为双语。空行或缺少翻译时可能少于总行数。 |
| `rewrite bytes=…` | 已返回响应体。结合 hit 日志判断翻译是否成功。 |
| `passthrough` | 保留原响应。辅助接口正常时也可能出现。 |
| `error stage=download` 或 `integrity` | 上游下载或校验失败。检查 GitHub 连接，保留校验。 |

如果没有请求日志，先确认更新了覆写本身，脚本地址以 `/scripts/lyrics.js?v=4` 结尾。若有请求日志但没有 start，检查响应是否完成、大小是否超过 2 MiB。

## 开发

运行 `node test.mjs`，需要 Node.js、Ruby、curl 和网络连接。测试下载固定版本脚本，检查 YAML、匹配范围、模拟响应和搜索页二进制字段处理，不连接 Spotify。

参考 [LOWERTOP](https://github.com/LOWERTOP/Shadowrocket-First#spotify-声田增强)、[Reukix](https://github.com/Reukix/ukix)、[yfamilys](https://yfamilys.com/shadowrocket) 和 [Stash 官方文档](https://stash.wiki/script/rewrite-requests)。
