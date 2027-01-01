import {readFileSync, writeFileSync} from 'node:fs'
const base = readFileSync('Spotify-Lyrics.stoverride','utf8').split('    url:')[0]
const script = readFileSync('scripts/lyrics.js','utf8').trimEnd().replace(/^(?=.)/gm,'      ')
const config = base.replace('Spotify 双语歌词','Spotify 双语歌词（DeepSeek）')
  .replace(/^desc:.*$/m, `desc: 请停用普通歌词覆写。启用 AI 并填写密钥后，机器翻译会优先向 DeepSeek 发送歌词，可能产生费用。
arguments-version: 1
arguments:
  enabled:
    type: switch
    title: 启用 AI 翻译
    default: false
  key:
    type: input
    title: DeepSeek API Key
    description: 留空使用普通翻译，请勿分享密钥。
    default: ''
  model:
    type: select
    title: DeepSeek 模型
    default: deepseek-flash
    options:
      - value: deepseek-flash
        label: Flash
      - value: deepseek-v4-pro
        label: V4 Pro`)
  .replace(/argument: '.*'/, "argument: '{\"enabled\":${args.enabled|json},\"key\":${args.key|json},\"model\":${args.model|json}}'")
writeFileSync('Spotify-DeepSeek.stoverride',config+'    interval: 86400\n    payload: |\n'+script+'\n')
