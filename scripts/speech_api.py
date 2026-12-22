from .neural import synthesize, followup
import json
from functools import lru_cache
from pathlib import Path

# Only bundled, public prompts may be reused. Never retain conversation text.
_lib=Path(__file__).resolve().parents[1]/"lib"
_fixed=set(json.loads((_lib/"lines.json").read_text(encoding="utf8")).values())
_fixed.update(p for row in json.loads((_lib/"indic.json").read_text(encoding="utf8")).values() for p in row)
_fixed.update(("When did you first notice it?", "What would you like the clinician to check?",
               "Thanks. What did you observe?", "ये कब से हो रहा है?", "आपने क्या देखा?",
               "Please check your transcript. Say yes or retry.", "Check the original text on screen."))
_fixed_voice=lru_cache(maxsize=18)(synthesize)

def speech_audio(text,lang,speaker):
    return (_fixed_voice if text in _fixed else synthesize)(text,lang,speaker)

from concurrent.futures import ThreadPoolExecutor
pool=ThreadPoolExecutor(max_workers=1)
questions={}
def ready_question(topic,lang):
    # Generate the next wording off the playback path. No case notes enter this cache.
    key=(topic,lang)
    task=questions.get(key)
    if task and not task.done():return ""
    questions[key]=pool.submit(followup,topic,lang)
    return task.result() if task and not task.exception() else ""


def speak(handler):
    length=int(handler.headers.get("Content-Length","0"))
    if handler.headers.get("Origin")!=f"http://127.0.0.1:{handler.server.server_port}" or not 1<length<4096 or handler.headers.get("Content-Type")!="application/json":
        return handler.send_error(400)
    try:
        data=json.loads(handler.rfile.read(length))
        text,lang,speaker=data["text"],data["lang"],data["speaker"]
        if not isinstance(text,str) or not 1<=len(text)<=380 or lang not in ("hi","mix","en") or speaker not in ("Mark","David","Zira"):
            return handler.send_error(400)
        generated=""
        if data.get("topic") in ("timeline","concern","review","observation"):
            generated=ready_question(data["topic"],lang)
        result=dict(speech_audio(generated or text,lang,speaker))
        result.update(text=generated or text,generated=bool(generated))
        return handler.send("application/json",json.dumps(result).encode())
    except (OSError,RuntimeError,KeyError,ValueError,TypeError):
        return handler.send_error(503)
