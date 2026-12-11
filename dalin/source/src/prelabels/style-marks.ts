import type { PrelabelSample } from './types'

const colors=['#ffc479','#83e2df','#c9adff','#d4ee8f','#ffa9bd','#abd9ff']
export function regionColor(sample:PrelabelSample,label:string) {
  const categories=[...new Set(sample.regions.map(r=>r.label))]
  return colors[categories.indexOf(label)%colors.length]
}
