// 401 の画家が台詞ごとにどう話すか。秒は録音（public/voice/painter）の息継ぎに合わせる。録り直したら見直す
import type { Feel } from './figure'
import type voices from './painter-voice.json'

export type Line = keyof typeof voices
// 目を向ける先。canvas は筆で絵を指す
export type Spot = 'canvas' | 'palette' | 'window' | 'door' | 'stack' | 'sofa' | 'floor' | 'up'
type Acting = { feel: Feel | [Feel, number][], look?: [Spot, from: number, to: number][] }

export const acting: Record<Line, Acting> = {
  whale: { feel: [['calm', 0], ['warm', .9], ['happy', 2.4], ['warm', 5.2]], look: [['canvas', .8, 3.2], ['palette', 5.2, 6.7]] },
  whale2: { feel: 'tease' },
  planet: { feel: [['calm', 0], ['surprise', 1.5], ['calm', 3.8], ['eerie', 7.6]], look: [['canvas', 1.2, 3.6]] },
  planet2: { feel: [['calm', 0], ['eerie', 3.2]], look: [['door', .2, 1.9]] },
  giant: { feel: [['calm', 0], ['eerie', 1.2], ['worry', 6.8]], look: [['window', .9, 3.6], ['up', 4.9, 6.4]] },
  giant2: { feel: [['calm', 0], ['eerie', 1.5], ['warm', 4.3]], look: [['canvas', 2.6, 4.4]] },
  moon: { feel: [['happy', 0], ['tired', 3.6], ['happy', 5.6]], look: [['canvas', .1, 1.9]] },
  moon2: { feel: 'warm', look: [['canvas', .1, 1.4]] },
  swap1: { feel: [['warm', 0], ['happy', 1.4]], look: [['canvas', .1, 1.3]] },
  swap2: { feel: 'tease', look: [['canvas', .2, 1.7]] },
  swap3: { feel: [['worry', 0], ['warm', 3.3]], look: [['canvas', 1.1, 3.2]] },
  whaleHear: { feel: [['surprise', 0], ['eerie', 2.1], ['warm', 3.2]], look: [['canvas', 4.4, 6]] },
  whaleSame: { feel: [['surprise', 0], ['happy', 4.2]], look: [['canvas', 1.1, 3.4]] },
  whaleAsk: { feel: [['happy', 0], ['tease', 2.2], ['happy', 6.1]], look: [['window', 1.1, 4.2]] },
  planetHear: { feel: [['surprise', 0], ['eerie', 1.9]] },
  planetSame: { feel: [['eerie', 0], ['surprise', 3.4]], look: [['canvas', 1, 3.1]] },
  planetAsk: { feel: [['happy', 0], ['eerie', 4.6]], look: [['window', 1.7, 4]] },
  giantHear: { feel: [['worry', 0], ['eerie', 2.1]] },
  giantSame: { feel: [['worry', 0], ['surprise', 4]], look: [['canvas', 1.9, 3.7]] },
  giantAsk: { feel: [['worry', 0], ['calm', 3.4], ['tease', 4.9]], look: [['window', 1.1, 3]] },
  rain: { feel: 'tired', look: [['canvas', 1.2, 3.2]] },
  storm: { feel: 'worry', look: [['palette', 4.2, 6.2]] },
  snow: { feel: [['surprise', 0], ['happy', 1]] },
  fog: { feel: [['calm', 0], ['tease', 2.5]] },
  sister: { feel: [['warm', 0], ['happy', 1.8]], look: [['door', .2, 1.5], ['up', 1.9, 2.9]] },
  sister2: { feel: [['happy', 0], ['tease', 4.3]] },
  sister3: { feel: [['calm', 0], ['tired', 2.1], ['tease', 5]], look: [['stack', 2.9, 5]] },
  watcher: { feel: [['tease', 0], ['calm', 3.1], ['worry', 6.6]], look: [['up', .3, 2.2], ['canvas', 3, 4.7], ['door', 6.6, 7.7]] },
  watcher2: { feel: [['calm', 0], ['tease', 3.2]], look: [['door', .9, 2.7]] },
  watcher3: { feel: [['warm', 0], ['worry', 1.6], ['eerie', 3.8]], look: [['window', 3.6, 5.1]] },
  door403: { feel: [['calm', 0], ['eerie', 2.9], ['calm', 4.7], ['eerie', 7.3]], look: [['door', .2, 2.6], ['floor', 4.9, 6.6]] },
  day: { feel: [['tired', 0], ['surprise', 1.6], ['tired', 3.4]], look: [['canvas', .1, 1.3]] },
  day2: { feel: [['tired', 0], ['tease', 2.2]], look: [['canvas', .1, 1.9]] },
  night: { feel: [['warm', 0], ['tired', 3.1]], look: [['canvas', .4, 2.4]] },
  bye: { feel: 'warm', look: [['door', 2.3, 3.6]] },
  open: { feel: 'warm' },
  hello1: { feel: [['warm', 0], ['worry', 3], ['warm', 5.6]], look: [['sofa', 1.4, 2.7], ['floor', 3.1, 5]] },
  hello2: { feel: [['surprise', 0], ['happy', .8]], look: [['up', 3.2, 4.4]] },
  dark: { feel: [['surprise', 0], ['worry', 1.8]], look: [['up', .1, 1.5]] },
  lit: { feel: 'happy', look: [['canvas', .7, 1.8]] },
  music: { feel: 'happy', look: [['canvas', 1.6, 2.7]] },
  sketch: { feel: [['calm', 0], ['happy', 2.4], ['tease', 4.1]], look: [['canvas', 4, 5.1]] },
}
