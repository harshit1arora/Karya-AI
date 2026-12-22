"""Local synthesis. Audio and case text stay in RAM. Only voice models are cached."""
import io, wave, json, re, threading, base64, functools, http.client
from pathlib import Path
import numpy as np
from piper import PiperVoice, SynthesisConfig
import pythoncom, win32com.client
from hashlib import md5

ROOT=Path(__file__).resolve().parents[1]
MODELS=ROOT.parent/"speech-models"/"hi"/"hi_IN"
catalog=json.loads((ROOT.parent/"voices.json").read_text(encoding="utf-8"))
guard=threading.Lock()

@functools.lru_cache(maxsize=2)
def voice(name):
    if name=="indian":
        from hashlib import sha256
        # navgurukul-ai/Indian_English_piper @ 2013262297e72874c1ea3bd80bfd7a772fd9e18a
        path=ROOT.parent/"speech-models"/"indian"/"hindi_accent.onnx"
        config_path=path.with_suffix(".json")
        if (sha256(path.read_bytes()).hexdigest()!="ecfa48acba1789b6e58f34d2df6f3a745063fe58fdc9637f7d1e4ee1a79f84ca"
            or sha256(config_path.read_bytes()).hexdigest()!="f1510c06f245141638c095c85b6d160b7ca9e31cbe3fb526de135c2db2fe26f6"):
            raise ValueError("Incomplete Indian voice")
    else:
        locale="en_US" if name in ("lessac","ryan") else "hi_IN"
        folder=MODELS.parents[1]/locale[:2]/locale/name/"medium"
        key=locale+"-"+name+"-medium"
        path=folder/"voice.onnx"
        if not path.exists():path=folder/(key+".onnx")
        for suffix in (".onnx",".onnx.json"):
            f=path.with_suffix(suffix)
            meta=catalog[key]["files"][f"{locale[:2]}/{locale}/{name}/medium/{key}{suffix}"]
            if f.stat().st_size!=meta["size_bytes"] or md5(f.read_bytes()).hexdigest()!=meta["md5_digest"]:
                raise ValueError("Incomplete voice")
        config_path=path.with_suffix(".onnx.json")
    # Keep worker threads available for microphone capture and animation.
    import onnxruntime as ort
    options=ort.SessionOptions()
    options.intra_op_num_threads=2
    options.inter_op_num_threads=1
    options.add_session_config_entry("session.intra_op.allow_spinning","0")
    from piper import PiperConfig
    config=PiperConfig.from_dict(json.loads(config_path.read_text(encoding="utf8")))
    return PiperVoice(config=config,session=ort.InferenceSession(str(path),sess_options=options,providers=["CPUExecutionProvider"]))

def english(text,speaker):
    pythoncom.CoInitialize()
    try:
        v=win32com.client.Dispatch("SAPI.SpVoice")
        v.Voice=v.GetVoices().Item(1 if speaker=="Zira" else 0)
        stream=win32com.client.Dispatch("SAPI.SpMemoryStream")
        stream.Format.Type=22
        v.AudioOutputStream=stream
        v.Rate=1 if speaker=="Mark" else 0
        v.Speak(text,16)
        data=bytes(stream.GetData())
        del stream,v
        return data
    finally:pythoncom.CoUninitialize()

def synthesize(text,lang,speaker):
    with guard:
        rate=22050
        name="indian" if lang=="en" else {"Zira":"priyamvada","Mark":"rohan","David":"pratham"}[speaker]
        try:v=voice(name)
        except (OSError,ValueError,RuntimeError):
            if name=="indian":
                name="lessac" if speaker=="Zira" else "ryan"
                v=voice(name)
            elif lang=="en":v=None
            else:v=voice("pratham" if speaker!="Zira" else "priyamvada")
        if v is None:raw=english(text,speaker)
        else:
            rate=v.config.sample_rate
            config=SynthesisConfig(length_scale=1.01 if speaker!="Mark" else .96,noise_scale=.64,noise_w_scale=.76)
            if name=="indian":
                # Preserve the conversational tempo when lowering the register.
                rate,pace={"Zira":(22050,1.14),"Mark":(19600,1.04),"David":(18300,.98)}[speaker]
                config=SynthesisConfig(length_scale=pace,noise_scale=.36,noise_w_scale=.60)
            sections=[c.audio_int16_bytes for c in v.synthesize(text,syn_config=config)]
            raw=bytes(int(rate*.115)*2).join(sections) if name=="indian" else b"".join(sections)
        if not raw:raise ValueError("No speech")
        pcm=np.frombuffer(raw,dtype="<i2").astype(np.float32)
        block=rate//40
        chunks=pcm[:len(pcm)//block*block].reshape(-1,block)
        levels=np.sqrt(np.mean(chunks**2,axis=1))
        levels=np.clip(levels/max(100,np.percentile(levels,92)),0,1)
        edges=np.mean(np.abs(np.diff(np.sign(chunks),axis=1)),axis=1)
        cues=np.column_stack((levels**.68,np.clip(1-edges*4,0,1)*levels)).round(2).tolist()
        with io.BytesIO() as buf:
            with wave.open(buf,"wb") as f:
                f.setparams((1,2,rate,0,"NONE","NONE"));f.writeframes(raw)
            return {"audio":base64.b64encode(buf.getvalue()).decode(),"cues":cues}

# Only documentation questions are eligible for generative replies. Do not pass
# raw case notes into the model or allow output to change any report field.
def followup(topic,lang):
    conn=http.client.HTTPConnection("127.0.0.1",11434,timeout=3)
    try:
        rules="You interview a doctor writing a case note. Reply with just one friendly short question. Never suggest an answer. No advice."
        words={
         "en":"what when how which did do you see notice observe would like to share tell me about the concern main problem start change since then first it began and has changed could describe your observations reviewer check clinician question should we ask for review",
         "hi":"क्या आप मुझे बताएं बताइए बता सकते हैं आपने देखा कब से ये यह परेशानी शुरू हुई हुआ बदलाव पहले अब तक कैसे किस बारे में डॉक्टर को सवाल पूछना चाहेंगे जाँच करनी है बताइये चाहती मुख्य समस्या था थी कुछ और",
         "mix":"क्या आप मुझे बताएं बताइए बता सकते हैं आपने देखा कब से ये यह परेशानी शुरू हुई हुआ बदलाव पहले अब तक कैसे किस बारे में डॉक्टर को सवाल पूछना चाहेंगे जाँच करनी है problem start change notice doctor review question check"
        }["en"]
        words+=" is are was were can symptoms symptom patient experiencing this issue earliest time have long been since begin appear before noticed noticed description important detail details concerns anything else about most specific observations need needs reviewing you like us them want please describe observed happened reported"
        subject={"timeline":"when the problem started","concern":"what the main problem is","observation":"what they observed","review":"what the reviewer should check"}[topic]

        prompt=f"Ask the doctor {subject}. Write in English, under 10 words, end with ?"
        payload=dict(model="qwen2.5:0.5b-instruct",system=rules,prompt=prompt,stream=False,options=dict(num_ctx=512,num_thread=2,num_predict=28,temperature=.55))
        conn.request("POST","/api/generate",json.dumps(payload),{"Content-Type":"application/json"})
        text=json.load(conn.getresponse()).get("response","").strip().strip('"')
        tokens=text.lower().rstrip("?").split()
        if not 4<=len(tokens)<=17 or not text.endswith("?") or not set(tokens)<=set(words.split()):return ""
        focus={"concern":"concern problem परेशानी समस्या","timeline":"start began begin appear when long since कब शुरू","observation":"observe notice see देखा","review":"reviewer clinician doctor डॉक्टर review"}[topic]
        if not set(tokens).intersection(focus.split()):return ""
        if lang=="en":return text
        # Localize only validated question slots. Never speak unverified free-form
        # output or ask the model to translate clinical evidence.
        mix=lang=="mix"
        if topic=="timeline":
            noun="प्रॉब्लम" if mix else "परेशानी"
            if "long" in tokens:return f"ये {noun} कितने समय से है?"
            if "notice" in tokens:return f"आपने पहली बार ये {noun} कब देखी?"
            return f"ये {noun} कब शुरू हुई थी?"
        if topic=="concern":
            return ("सबसे ज़रूरी " if "most" in tokens else "अभी की ")+("प्रॉब्लम" if mix else "परेशानी")+" क्या है?"
        if topic=="observation":
            return "आपने "+("और " if "else" in tokens else "")+"क्या "+("नोटिस किया?" if mix else "देखा?")
        return ("रिव्यू में " if mix else "डॉक्टर से ")+("क्या जाँचना है?" if "check" in tokens else "क्या पूछना है?")
    except (ValueError,OSError,http.client.HTTPException):return ""
    finally:conn.close()
