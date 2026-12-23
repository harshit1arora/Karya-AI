import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { quickIntent, isWait } from "../lib/voice/phrases";
import { quoteIsGrounded, quotedNumber } from "../lib/voice/grounding";
import { command } from "../lib/liveVoice";
import { guard, interpret } from "../lib/server/companion";
import { organizerPacks } from "../lib/organizer";
import * as grounding from "../lib/voice/grounding";

// Run the route handlers with isolated storage, session and provider boundaries.
function load(file:string, mocks:Record<string,unknown>={}) {
  const code=ts.transpileModule(readFileSync(file,"utf8"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText;
  const result:Record<string,Function>={};
  const resolve=(name:string)=>name==="server-only"?{}:mocks[name]??require(name);
  new Function("exports","require","process",code)(result,resolve,{env:{KARYA_SESSION_SECRET:"x".repeat(32)}});
  return result;
}
test("standalone pause, confirmations and negated questions",()=>{
  for (const x of ["stop","बस","please wait","ek minute ruko"]) assert.ok(isWait(x),x);
  for (const x of ["stop valve open","बस दो घंटे","Can I stop the motor?","stop ७८","stop?"]) assert.equal(isWait(x),false,x);
  for (const x of ["Sahi hai?","not done yet","don't continue","no further problems","not confirmed","next?"]) assert.equal(quickIntent(x),null,x);
  assert.equal(command("Sahi hai?"),"note");
  assert.equal(quickIntent("yes"),"confirm_yes");
  for (const x of ["no","Nahi, 78 galat","नहीं ७८ गलत है","Nahi, 78.5 galat"]) assert.equal(quickIntent(x),"confirm_no");
  assert.match(guard("Can I stop the motor?")||"",/reviewer/);
  const r=interpret({character:"Arin",task:organizerPacks[0].id,step:1,index:0,text:"Nahi, 78 galat"},{intent:"answer",value:"78",language:"mix"});
  assert.equal(r.kind,"reply");
});
test("quotes need a continuous complete source span and the number in that span",()=>{
  assert.ok(quoteIsGrounded("motor temperature 78","Motor temperature seventy-eight degrees."));
  assert.ok(quoteIsGrounded("७८","Reading 78."));
  for (const q of ["motor temperature 87 degrees","temperature motor 78 degrees","8","78 degree"])
    assert.equal(quoteIsGrounded(q,"motor temperature 78 degrees"),false,q);
  assert.equal(quotedNumber("temperature -78",78),false);
  assert.equal(quotedNumber("temperature 78.5",78),false);
  assert.equal(quotedNumber("temperature ७८",78),true);
});
test("no model or a mistaken model cannot advance, restore or certify a reading",async()=>{
  for(const live of [false,true]){
    const {understand}=load("lib/server/understand.ts",{
      "../voice/grounding":grounding,
      "./sarvam":{sarvamKey:()=>live,chatJson:async()=>({intent:"next_step",values:[{field:"motor_temperature",quote:"reading is 78 degrees",value:78}]})}
    });
    const run=(transcript:string)=>understand({transcript,stepId:"S4",lang:"en-IN",pending:[{fieldId:"motor_temperature",value:78}]});
    assert.equal((await run("yes")).intent,"confirm_yes");
    const rejection=await run("Nahi, 78 galat");
    assert.equal(rejection.intent,"confirm_no");
    assert.deepEqual(rejection.values,[]);
    assert.equal((await run("not done yet")).intent,"question");
    assert.equal((await run("Sahi hai?")).intent,"question");
    assert.ok((await run("Can I stop the motor?")).escalation);
    const observation=await run("reading is 87 degrees");
    assert.deepEqual(observation.values.map((x:{value:number})=>x.value),[87]);
    assert.deepEqual(observation.disagreements,[]);
  }
});
function request(body:BodyInit,headers:Record<string,string>={}) {
  return new Request("http://localhost/api/account",{method:"POST",headers:{origin:"http://localhost","content-length":"512",...headers},body});
}
test("guest buckets are independent and a concurrent signup has one winner",async()=>{
  let created=false, sessions=0;
  const {POST}=load("app/api/account/route.ts",{
    "@/lib/account":{startSession:async()=>{sessions++}},
    "../../../lib/storage":{get:async()=>created?{}:null,put:async()=>{if(created)throw Error("exists");created=true}}
  });
  const signup=()=>POST(request(new URLSearchParams({mode:"signup",name:"Test",email:"worker@example.invalid",password:"example-only"})));
  const replies=await Promise.all([signup(),signup()]);
  assert.deepEqual(replies.map(r=>r.headers.get("location")).sort(),["http://localhost/app","http://localhost/login?mode=signup&error=exists"]);
  assert.equal(sessions,1);
  const guest=(id:string)=>POST(request(new URLSearchParams({mode:"guest",start:"setup"}),{cookie:"guest_limit="+id.repeat(32)}));
  for(let i=0;i<30;i++)assert.equal((await guest("a")).status,303);
  assert.equal((await guest("a")).status,429);
  assert.equal((await guest("b")).status,303);
});
test("AAC reaches STT, invalid media has a distinct error, TTS failures never speak untranslated words",async()=>{
  let spoken=0;
  const provider=load("lib/server/sarvam.ts");
  const mocks={"@/lib/account":{currentWorker:async()=>({id:"audio-test"})},"@/lib/server/sarvam":{
    ...provider,sarvamKey:()=>true,speechToText:async()=>({transcript:"ok"}),translate:async()=>{throw Error("offline")},textToSpeech:async()=>{spoken++;return "test"}
  }};
  const stt=load("app/api/sarvam/stt/route.ts",mocks);
  const tts=load("app/api/sarvam/tts/route.ts",mocks);
  const audio=(type:string)=>{
    const form=new FormData();
    form.append("file",new Blob(["fixture"],{type}),"input");
    return stt.POST(request(form));
  };
  assert.equal((await audio("audio/aac")).status,200);
  assert.equal((await audio("text/plain")).status,415);
  const speech=(lang:string)=>tts.POST(request(JSON.stringify({text:"hello",source_language_code:"en-IN",language_code:lang})));
  assert.equal((await speech("hi-IN")).status,502);
  assert.equal(spoken,0);
  for(let i=0;i<65;i++) assert.equal((await speech("en-IN")).status,200);
  assert.equal((await audio("audio/webm")).status,200);
});

test("stale microphone open cannot release a newer loop, and offline confirmations act once",async()=>{
  const opens:Array<()=>void>=[];
  const events:string[]=[];
  class MicRecorder {
    open(){return new Promise<void>(resolve=>opens.push(resolve))}
    close(){}
    cancel(){}
  }
  class VoicePlayer {unlock(){} stop(){}}
  const store={
    tasks:[{id:"test",currentStepId:"S4",conflicts:[],messages:[]}],
    addExchange:()=>"message",notify:()=>{},
    confirmField:()=>events.push("yes"),rejectField:()=>events.push("no"),
    submitUtterance:()=>{events.push("record");return {found:[{fieldId:"motor_temperature",value:78}],reply:"78?"}}
  };
  const {useVoiceAgent}=load("components/copilot/useVoiceAgent.ts",{
    react:{useState:(x:unknown)=>[x,()=>{}],useCallback:(f:Function)=>f,useEffect:()=>{},useRef:(current:unknown)=>({current})},
    "@/store/useAppStore":{useAppStore:Object.assign(()=>"S4",{getState:()=>store})},
    "@/lib/step-requirements":{requirements:()=>[]},
    "@/lib/voice/client":{MicRecorder,VoicePlayer,understandTurn:async()=>null,synthesize:async()=>({text:"test"}),speakWithDevice:async()=>true}
  });
  const agent=useVoiceAgent({taskId:"test",lang:"en-IN",liveApi:true,onAdvance:()=>false});
  agent.press();agent.halt();agent.press();
  opens[0]();
  await new Promise(resolve=>setImmediate(resolve));
  agent.press();
  assert.equal(opens.length,2);
  agent.halt();
  opens[1]();
  await agent.sendText("temperature 78");
  await agent.sendText("Sahi hai?");
  await agent.sendText("Nahi, 78 galat");
  await agent.sendText("temperature 78");
  await agent.answerPending(true);
  assert.deepEqual(events,["record","no","record","yes"]);
  agent.halt();
});
