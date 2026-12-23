import { wave } from "./clip";
export type Language = "auto" | "en" | "hi" | "mix";
export function command(s: string) {
  if (/[?？]/.test(s)) return "note";
  const a = s
    .trim()
    .toLowerCase()
    .replace(/[,،]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/[.!?।]+$/g, "")
    .trim();
  if (
    /^(stop listening|end (voice|conversation|session)|mic off|बस करो|माइक बंद करो|बंद करो|bas karo|mic band karo)$/.test(
      a,
    )
  )
    return "end";
  if (
    /^(yes|yeah|yep|that’s right|that's right|that is right|yes please|yes that's right|yes correct|haan|han|हाँ|हां|जी हाँ|जी हां|ठीक है|theek hai|haan ji|जी सही है|बिलकुल सही|confirm|confirmed|yes confirm|हाँ सही है|हां सही है|हाँ, सही है|haan sahi hai|bilkul sahi|बिल्कुल सही|yes that is correct|save it|कन्फर्म|कंफर्म|कन्फ़र्म|कंफर्म करो|सही है|सही हे|sahi hai)$/.test(
      a,
    )
  )
    return "confirm";
  if (
    /^(no|nope|नहीं|नही|nahi|nahin|retry|गलत है|galat hai|फिर से बोलूंगा|रीट्राई|cancel|try again|start over|दोबारा|दुबारा|फिर से|dobara|phir se)$/.test(
      a,
    )
  )
    return "retry";
  if (/^(stop|wait|रुको|रुकिए|ruko)$/.test(a)) return "pause";
  if (
    /^(english|hindi|hinglish|हिंदी|हिन्दी|हिंग्लिश|इंग्लिश)( में| please| mein)?( बोलो| बात करो)?$/.test(
      a,
    )
  )
    return /hinglish|हिंग्लिश/.test(a)
      ? "mix"
      : /english|इंग्लिश/.test(a)
        ? "en"
        : "hi";
  return "note";
}
export async function openVoice(
  start: () => void,
  turn: (blob: Blob) => void,
  ended: () => void,
) {
  const ctx = new AudioContext({ sampleRate: 16000 });
  let stream: MediaStream | undefined,
    closed = false;
  function close() {
    if (closed) return;
    closed = true;
    stream?.getTracks().forEach((t) => t.stop());
    void ctx.close();
  }
  try {
    await ctx.resume();
    await ctx.audioWorklet.addModule("/studio/listener.js");
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });
    const input = ctx.createMediaStreamSource(stream),
      node = new AudioWorkletNode(ctx, "karya-listener");
    const analyser=ctx.createAnalyser();
    analyser.fftSize=512;
    const samples=new Float32Array(analyser.fftSize);
    input.connect(analyser).connect(node).connect(ctx.destination);
    node.port.onmessage = ({ data }) => {
      if (!closed) {
        if (data === "start") start();
        else turn(wave(data));
      }
    };
    stream.getAudioTracks()[0].onended = ended;
    node.onprocessorerror = ended;
    return {
      close,
      level(){
        if(closed) return 0;
        analyser.getFloatTimeDomainData(samples);
        let sum=0;
        for(const sample of samples) sum+=sample*sample;
        return Math.min(1,Math.sqrt(sum/samples.length)*9);
      },
      update(playing: boolean, enabled: boolean) {
        node.port.postMessage({ playing, enabled });
      },
    };
  } catch (error) {
    close();
    throw error;
  }
}
