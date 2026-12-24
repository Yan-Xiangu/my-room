// 这里是电脑桌面上显示的全部内容，改完保存即可
export const owner = '我的房间'

// 妹妹的配色：iris 银紫，nocturne 墨紫。网址加 ?look=nocturne 可以临时切换
export const look: 'iris' | 'nocturne' = 'iris'

export type Project = { name: string, kind: string, color: string, text: string, link?: string }

export const projects: Project[] = [
  { name: '我的房间', kind: '网页', color: '#c2603f', text: '就是你现在待着的这间屋子。Three.js 和 WebGPU。' },
  { name: '第一夜', kind: '小游戏', color: '#3b7f74', text: '妹妹和画家，今晚有一个不是人。' },
  { name: '第一天', kind: '小游戏', color: '#7a5aa0', text: '门里门外，各有一个妹妹。试玩版。' },
  { name: 'tokyo-platform', kind: '灵感来源', color: '#8a7256', text: '这个房间的窗外街景来自 norio 的高円寺站。', link: 'https://github.com/norio/tokyo-platform' },
]

export const defaultNote = '欢迎回家。\n\n这里的内容会自动保存在浏览器里。'

export type Track = { title: string, mood: string, bpm: number, color: string, chords: number[][], lead: number[] }

// 和音は MIDI ノート番号
export const tracks: Track[] = [
  {
    title: '放課後のベランダ', mood: 'lo-fi', bpm: 74, color: '#d98c5f',
    chords: [[53, 60, 64, 67], [52, 59, 62, 67], [50, 57, 60, 65], [48, 55, 59, 64]],
    lead: [72, 0, 76, 79, 0, 76, 74, 0, 72, 0, 69, 0, 71, 72, 0, 0],
  },
  {
    title: '深夜二時の高円寺', mood: 'night drive', bpm: 66, color: '#5f78b8',
    chords: [[45, 52, 55, 60], [41, 48, 52, 57], [48, 55, 59, 64], [43, 50, 53, 59]],
    lead: [0, 69, 0, 72, 76, 0, 74, 0, 0, 72, 0, 67, 69, 0, 0, 0],
  },
  {
    title: '雨上がり', mood: 'ambient', bpm: 58, color: '#6ba292',
    chords: [[50, 57, 61, 66], [47, 54, 57, 62], [43, 50, 54, 59], [45, 52, 57, 61]],
    lead: [78, 0, 0, 74, 0, 0, 73, 0, 69, 0, 0, 0, 71, 0, 0, 0],
  },
]
