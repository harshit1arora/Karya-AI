import indic from "./indicCues.json";
import timing from "./cues.json";
import type { Articulation } from "./portrait";
const tracks: Record<string, number[][]> = { ...timing, ...indic };
// Microsoft SAPI visemes. Bilabials close, rounded vowels narrow the lips.
export function shape(id: number): Articulation {
  if ([0, 21].includes(id)) return { open: 0, round: 0 };
  if ([7, 8, 10, 11].includes(id)) return { open: 0.66, round: 0.94 };
  if ([1, 2, 3, 9].includes(id)) return { open: 0.95, round: 0.1 };
  if ([4, 5, 6].includes(id)) return { open: 0.48, round: 0.05 };
  if ([16, 17].includes(id)) return { open: 0.32, round: 0.74 };
  return { open: 0.19, round: 0.25 };
}
export function articulate(key: string, ms: number) {
  const track = tracks[key] || [];
  let i = 0;
  while (i + 1 < track.length && track[i + 1][0] <= ms) i++;
  const a = shape(track[i]?.[1] ?? 0),
    b = shape(track[i + 1]?.[1] ?? 0);
  const weight = track[i + 1]
    ? Math.max(0, 1 - (track[i + 1][0] - ms) / 48)
    : 0;
  return {
    open: a.open + (b.open - a.open) * weight,
    round: a.round + (b.round - a.round) * weight,
  };
}
// The loopback engine emits mono PCM16 WAV. Measure each 25 ms window
// independently so scrubbing, buffering and interruption stay tied to playback.
export function speechShapes(audio: string, cues: number[][]) {
  const bytes = atob(audio);
  if (bytes.slice(0,4) !== "RIFF" || bytes.slice(36,40) !== "data" ||
      bytes.charCodeAt(22)!==1 || bytes.charCodeAt(34)!==16) return cues;
  const rate = bytes.charCodeAt(24) + bytes.charCodeAt(25)*256;
  if (rate<8000) return cues;
  const pole = (hz:number)=>1-Math.exp(-2*Math.PI*hz/rate);
  const bottom=pole(500), top=pole(1750);
  let low=0, high=0;
  return cues.map(([energy],i)=>{
    let bass=0, middle=0, hiss=0;
    const end=Math.min(bytes.length-1,44+2*Math.floor((i+1)*rate/40));
    for(let j=44+2*Math.floor(i*rate/40); j<end;j+=2){
      const sample=(bytes.charCodeAt(j)|(bytes.charCodeAt(j+1)<<8))<<16>>16;
      low+=bottom*(sample-low);
      high+=top*(sample-high);
      bass+=low*low;
      middle+=(high-low)**2;
      hiss+=(sample-high)**2;
    }
    const total=1+bass+middle+hiss;
    const vowel=1-hiss/total;
    const open=Math.min(1,Math.max(0,(energy-.045)*(.36+.76*vowel)));
    return [open,Math.min(1,Math.max(0,(bass/total-.48)*2.3))*Math.min(1,open*2)];
  });
}

export function playbackShape(track:number[][], seconds:number) {
  const position=Math.max(0,seconds*40);
  const i=Math.floor(position);
  const blend=(k:number)=>{
    const point=(j:number)=>track[j]?.[k]??0;
    const smooth=(j:number)=>point(j-1)*.12+point(j)*.68+point(j+1)*.2;
    return smooth(i)*(1-position+i)+smooth(i+1)*(position-i);
  };
  return {open:blend(0), round:blend(1)};
}
