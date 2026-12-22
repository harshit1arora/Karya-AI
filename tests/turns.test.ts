import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { gesture, portrait } from "../lib/portrait";

test("speech interrupts playback and the next turn can start while the server works", () => {
  const messages: unknown[] = [];
  class Processor {
    port = { postMessage: (m: unknown) => messages.push(m), onmessage: (_: any) => {} };
  }
  let listener!: Processor & { process: (input: Float32Array[][]) => boolean };
  runInNewContext(readFileSync("public/studio/listener.js", "utf8"), {
    AudioWorkletProcessor: Processor, sampleRate: 16000,
    registerProcessor: (_: string, C: new () => typeof listener) => { listener = new C(); }
  });
  const feed = (amp: number, frames: number) => {
    for(let j=0;j<frames;j++) listener.process([[new Float32Array(128).fill(amp)]]);
  };
  listener.port.onmessage({data:{playing:true,enabled:true}});
  feed(.1,40);
  feed(0,35);
  feed(.1,40);
  assert.deepEqual(messages,["start"]);
  feed(0,95);
  assert.equal(messages.length,2);
  feed(.1,40);
  assert.equal(messages[2],"start");
});

test("the doctor moves lips and raises one hand during an explanation",()=>{
  const size=240;
  const ctx={createImageData:()=>({data:new Uint8ClampedArray(size*size*4)}),putImageData:()=>{}};
  let snapshot: Uint8ClampedArray;
  Object.assign(ctx,{putImageData:({data}:ImageData)=>{snapshot=data.slice()}});
  const draw=portrait(ctx as unknown as CanvasRenderingContext2D,size);
  for(const female of [true,false]){
    draw(female,0,0,{open:0,round:0},0,false,0);
    const idle=snapshot!;
    draw(female,0,0,{open:1,round:.5},0,false,1);
    const changed=(x:number,y:number)=>snapshot[(size*y+x)*4]!==idle[(size*y+x)*4];
    assert.ok(changed(120,139));
    assert.ok(changed(184,192));
    assert.equal(changed(56,192),false);
  }
});

test("gestures are sparse and rest between phrases",()=>{
  const pose=(at:number,turn=0,duration=9)=>gesture({open:1,round:0,at,turn,duration});
  assert.equal(pose(0),0);
  assert.ok(pose(1.5)>0);
  assert.ok(pose(1.5,1)<0);
  assert.equal(pose(4),0);
  assert.equal(pose(1,0,1.8),0);
  assert.equal(pose(1.5,3),0);
});

import { playbackShape, speechShapes } from "../lib/articulation";
test("voice tracks follow playback time, distinguish sound spectra and settle in silence",()=>{
  const bytes = Buffer.alloc(44+4*400*2);
  bytes.write("RIFF");bytes.write("data",36);
  bytes.writeUInt16LE(1,22);bytes.writeUInt16LE(16000,24);bytes.writeUInt16LE(16,34);
  for(let j=0;j<800;j++) bytes.writeInt16LE(Math.floor(12000*Math.sin(2*Math.PI*j*(j<400?250:4800)/16000)),44+j*2);
  const track=speechShapes(bytes.toString("base64"),[[.8,0],[.8,0],[0,0],[0,0]]);
  assert.ok(track[0][1]>track[1][1]);
  assert.ok(track[0][0]>track[1][0]);
  assert.ok(playbackShape(track,.0125).open<playbackShape(track,0).open);
  assert.deepEqual(playbackShape(track,.075),{open:0,round:0});
  assert.deepEqual(playbackShape(track,3),{open:0,round:0});
});

test("cursor moves eyes and torso in the intended direction and respects reduced motion",()=>{
  const size=240;
  const pixels=new Uint8ClampedArray(size*size*4);
  const ctx={createImageData:()=>({data:pixels}),putImageData:()=>{}} as unknown as CanvasRenderingContext2D;
  const draw=portrait(ctx,size);
  function pose(x:number,y:number,quiet=false){
    draw(true,0,0,{open:0,round:0},x,quiet,0,0,0,0,y);
    // Use the eye span midpoint so directional shading cannot overweight one eye.
    let minX=size,maxX=0,sy=0,n=0,body=0,width=0;
    for(let j=0;j<size;j++){
      const k=(220*size+j)*4;
      if(pixels[k+3]){body+=j;width++;}
      for(let row=86;row<128;row++){
        const at=(row*size+j)*4;
        if(pixels[at]>216 && pixels[at+1]>215 && pixels[at+2]>205){
          minX=Math.min(minX,j);maxX=Math.max(maxX,j);sy+=row;n++;
        }
      }
    }
    assert.ok(n>0);
    return {x:(minX+maxX)/2,y:sy/n,body:body/width};
  }
  const center=pose(0,0),left=pose(-1,0),right=pose(1,0);
  assert.ok(left.x<center.x-10 && right.x>center.x+10);
  assert.ok(left.body<center.body && right.body>center.body);
  assert.ok(pose(0,-1).y<center.y-5 && pose(0,1).y>center.y+5);
  assert.deepEqual(pose(-1,1,true),pose(0,0,true));
});
