# spotify-pass

适用于 Stash 的两个独立覆写，可单独使用或同时开启。无需替换现有代理配置。

| 复制订阅链接 | 功能 |
| --- | --- |
| [Spotify 广告过滤](https://raw.githubusercontent.com/hedong2001/spotify-pass/main/Spotify.stoverride) | 过滤首页和搜索页部分广告，拒绝部分广告请求。无法保证移除音频广告。 |
| [Spotify 双语歌词](https://raw.githubusercontent.com/hedong2001/spotify-pass/main/Spotify-Lyrics.stoverride) | 歌词补全、简体中文翻译及播放页浮动歌词处理。默认译文在上，无需百度密钥。 |

## 安装与验证

1. 长按上表链接复制地址，在 Stash 的「覆写」中添加远程覆写，粘贴地址并启用。关闭其他处理相同 Spotify 接口的脚本。
2. 在 Stash 中启用 HTTP 引擎和 HTTPS 解密。仅安装自己设备上由 Stash 生成的 CA。在 iOS 安装描述文件后，前往「设置 → 通用 → 关于本机 → 证书信任设置」开启对应证书的完全信任。
3. 确认脚本资源下载成功，重新启动 Spotify，刷新首页、搜索歌曲或打开一首有歌词的外语歌曲。可在 Stash 日志中检查 spotify-pass-ads 或 spotify-pass-lyrics 是否触发。
4. 如果出现空白页面或播放异常，逐个停用覆写并重启 Spotify 排查。恢复原配置时删除覆写。若不再使用 HTTPS 解密，也可关闭解密并移除对应证书。

## 范围与隐私

- 这两个覆写只添加 Spotify spclient 主机的解密和改写规则，不改代理节点或会员配置，不提供 Premium 权益。
- HTTPS 解密使 Stash 能看到匹配主机的明文流量。歌词模块会处理播放状态和歌曲信息，可能向网易云、LRCLIB 及第三方翻译服务发送歌曲信息或歌词文本。介意时只启用广告过滤。
- 两个覆写引用同一份[固定版本的第三方脚本](https://github.com/LOWERTOP/Shadowrocket-First/blob/164becd1a976eb515326e8851a3b4074ee4cb0b4/JS/Spotify.js)，按不同 URL 触发。脚本资源每 24 小时检查一次。更新脚本版本需更新覆写。
- 已做本地模拟测试，尚未在 Stash 真机验证。效果取决于客户端版本、响应格式和外部服务可用性。

## 开发

运行 `node test.mjs`，需要 Node.js、Ruby、curl 和网络连接。测试下载固定版本脚本，检查 YAML、匹配范围、模拟响应和搜索页二进制字段处理，不连接 Spotify。

参考 [LOWERTOP](https://github.com/LOWERTOP/Shadowrocket-First#spotify-声田增强)、[Reukix](https://github.com/Reukix/ukix)、[yfamilys](https://yfamilys.com/shadowrocket) 和 [Stash 官方文档](https://stash.wiki/script/rewrite-requests)。
