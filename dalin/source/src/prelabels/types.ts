export type PrelabelRegion = {
  point?: string
  label: string
  x: number
  y: number
  w: number
  h: number
  note: string
}

export type PrelabelSample = {
  id: string
  title: string
  path: string
  width: number
  height: number
  source: string
  sourceUrl: string
  author: string
  license: string
  originalId: string
  annotationOrigin: string
  mediaKind?: 'generated'|'photo'|'video'
  prompt?: string
  visualNote?: string
  checkpoints?: { name: string; category: string }[]
  regions: PrelabelRegion[]
}

export type InspectionRun = {
  media?: 'video' | 'photo'
  sampleId: string
  startedAt: string
  durationMs: number
  regionCount: number
  classCount: number
}

export type VideoSample = PrelabelSample & {
  kind: 'official' | 'simulation' | 'local'
  shortTitle: string
  process: string
  related: string
  sourceTime: string
  licenseUrl?: string
  remoteUrl?: string
  startSeconds?: number
  previewSeconds?: number
  annotationFile?: string
  videoSha256?: string
}

export type StreamBox = {id:number; x:number; y:number; w:number; h:number}
export type StreamClip = {
  frames:{boxes:StreamBox[]; transform?:number[]}[]
  cues:{frame:number; label:string}[]
}
