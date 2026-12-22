"""Loopback preview only. Never fetch weights or write user audio."""

import os, threading, io, wave, numpy as np
from concurrent.futures import ThreadPoolExecutor, wait, FIRST_COMPLETED

# Each recognizer gets a single worker. Whisper mutates its positional embedding,
# so even a cancelled in-flight encoder must finish before the next one starts.
_whisper_pool = ThreadPoolExecutor(max_workers=1)
_hindi_pool = ThreadPoolExecutor(max_workers=1)
from pathlib import Path

gate = threading.Lock()

REGIONAL = frozenset("ta te kn pa mr bn gu ml ur as ne sd sa".split())

def detected_language(prob, previous=None):
    top = max(prob, key=prob.get)
    # Prior context can break a weak tie, but never override a new top language.
    if top in REGIONAL and prob[top] >= (.48 if previous == top else .65):
        return top
    if top not in ("hi","en") and prob[top] >= .5:
        return None
    return "en" if prob["en"] > .55 else "hi"

weights = Path(
    os.environ.get("KARYA_WHISPER", str(Path.home() / ".cache/whisper/base.pt"))
)
# Checkpoints are local and verified before launch. No remote fallback.
model = None


# Replace Whisper's Linear subclass with torch's CPU int8 operator.
def pack(block):
    for name, layer in block.named_children():
        if isinstance(layer, torch.nn.Linear):
            layer.__class__ = torch.nn.Linear
            layer.qconfig = torch.ao.quantization.default_dynamic_qconfig
            setattr(block, name, torch.ao.nn.quantized.dynamic.Linear.from_float(layer))
        else:
            pack(layer)


def prepare_whisper():
    global torch,whisper,model,positions
    import torch,whisper
    torch.set_num_threads(2)
    loaded=whisper.load_model(str(weights),device="cpu")
    if weights.name=="small.pt":pack(loaded)
    positions=loaded.encoder.positional_embedding
    model=loaded


def whisper_turn(raw,lang,cancel=None):
    if model is None: prepare_whisper()
    with torch.inference_mode():
        return decode(raw,lang,cancel)

def decode(raw, lang, cancel=None):
    with wave.open(io.BytesIO(raw)) as f:
        if (f.getnchannels(), f.getsampwidth(), f.getframerate()) != (1, 2, 16000):
            return {"language": lang, "text": ""}
        samples = (
            np.frombuffer(f.readframes(320000), np.int16).astype(np.float32) / 32768
        )
    if len(samples) < 4800 or np.max(np.abs(samples)) < 0.01:
        return {"language": lang, "text": ""}
    if cancel and cancel.is_set(): return None
    # Only compute the spectrogram for the portion of the clip that will be encoded.

    # This preview serializes calls with gate. Keep trailing silence for short turns.
    frames = min(3000, max(480, (len(samples) // 320 + 120) * 2))
    model.encoder.positional_embedding = positions[: frames // 2]
    mel = whisper.log_mel_spectrogram(whisper.pad_or_trim(samples, frames * 160))
    encoded = model.encoder(mel.unsqueeze(0))
    model.dims.n_audio_ctx = frames // 2
    if lang not in ("hi", "en") and lang not in REGIONAL:
        if cancel and cancel.is_set(): return None
        _, prob = model.detect_language(encoded)
        p = prob[0]
        lang = detected_language(p, lang.removeprefix("auto-"))
        if not lang: return {"language": "auto", "text": ""}
    if cancel and cancel.is_set(): return None
    opts = whisper.DecodingOptions(
        language=lang,
        fp16=False,
        without_timestamps=True,
        sample_len=min(120, 12 + int(len(samples) / 1600)),
    )
    if lang == "hi":
        opts = whisper.DecodingOptions(
            language="hi",
            fp16=False,
            without_timestamps=True,
            prompt="समय: मिनट, घंटे, दिन, हफ्ते, महीने। आधा, डेढ़, ढाई, साढ़े। हिंदी और English.",
            sample_len=min(128, 20 + int(len(samples) / 1200)),
        )
    result = whisper.decode(model, encoded, opts)[0]

    if (
        result.avg_logprob < -1.1
        or result.no_speech_prob > 0.75
        or result.compression_ratio > 2.4
    ):
        return {"language": lang, "text": ""}
    if lang == "hi" and (
        result.avg_logprob < -0.78
        or any("\u0600" <= c <= "\u06ff" for c in result.text)
    ):
        return {"language": lang, "text": ""}
    text = result.text.strip()
    # Reject looping decoder output rather than turning repetition into evidence.
    tokens=text.split()
    if len(tokens)>=6 and len(tokens)%2==0 and tokens[:len(tokens)//2]==tokens[len(tokens)//2:]:
        text=""
    if "समय और अवधि" in text or "Hindi and English" in text:
        text = ""
    return {"text": text, "language": lang}


import json,re
hindi=None
model_dir=Path(__file__).resolve().parents[2]/"hindi-engine"/"vosk-model-small-hi-0.22"
if model_dir.is_dir():
    import vosk
    vosk.SetLogLevel(-1)
    hindi=vosk.Model(str(model_dir))

def hindi_candidate(raw):
    if hindi:
        with wave.open(io.BytesIO(raw)) as f:
            if (f.getnchannels(),f.getsampwidth(),f.getframerate())!=(1,2,16000):
                return {"language":"hi","text":""}
            pcm=f.readframes(320000)
        # Skip long silent tails without cutting soft final consonants.
        samples=np.frombuffer(pcm,dtype="<i2")
        voiced=np.flatnonzero((samples>160)|(samples< -160))
        if not len(voiced):
            return {"language":"hi","text":""}
        pcm=pcm[:2*(int(voiced[-1])+3200)]
        reader=vosk.KaldiRecognizer(hindi,16000)
        reader.SetWords(True)
        reader.AcceptWaveform(pcm)
        result=json.loads(reader.FinalResult())
        words=result.get("result",[])
        text=result.get("text","")
        # Free dictation only. Never force ambiguous speech into a number grammar.
        if confident_hindi(text,words):
            return {"language":"hi","text":text}
        if tentative_duration(words):
            return {"language":"hi","text":text,"checkNumber":True}
    return None


def tentative_duration(words):
    # A weak number is only a proposal. Require a strong unit and context and
    # mark the transcript for explicit verification in the confirmation UI.
    if len(words)<3 or sum(w["conf"] for w in words)/len(words)<.85:
        return False
    weak=[i for i,w in enumerate(words) if w["conf"]<.8]
    if len(weak)!=1 or weak[0]+1>=len(words):
        return False
    i=weak[0]
    return (words[i]["conf"]>=.50 and words[i+1]["conf"]>=.95
        and words[i]["word"] in "एक दो तीन चार पांच पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह बीस आधा डेढ़ ढाई".split()
        and words[i+1]["word"] in "दिन दिनों घंटे घंटा मिनट सप्ताह हफ्ते हफ़्ते महीने साल सेकंड".split())


def confident_hindi(text,words):
    if not words:
        return False
    scores = [w["conf"] for w in words]
    mean = sum(scores)/len(scores)
    if min(scores) < .60 or mean < .89 or tentative_duration(words):
        return False
    if text in ("सही है","हाँ","फिर से","रुको","आगे","बस"):
        return mean >= .94
    return bool(re.search(
        r"(?:^| )(?:दिन(?:ों)?|घंट[ाेों]+|मिनट|सप्ताह|हफ्त[ेाों]+|हफ़्त[ेाों]+|महीन[ेाों]+|साल|सेकंड|फोटो|तस्वीर|दोबारा|दुबारा|खांसी|बुखार)(?: |$)",
        text))


def recognize_turn(raw,lang):
    if not hindi or (lang not in ("auto","hi") and not lang.startswith("auto-")):
        return _whisper_pool.submit(whisper_turn,raw,lang).result()
    quick = _hindi_pool.submit(hindi_candidate,raw)
    cancelled = threading.Event()
    full = _whisper_pool.submit(whisper_turn,raw,lang,cancelled)
    try:
        done,_ = wait((quick,full),return_when=FIRST_COMPLETED)
        if quick in done and not quick.exception() and quick.result():
            return quick.result()
        result = full.result()
        if (not result["text"] or result["language"]=="hi") and not quick.exception():
            return quick.result() or result
        return result
    finally:
        cancelled.set()
        full.cancel()
        quick.cancel()


def recognize(raw, lang):
    return recognize_turn(raw, lang)["text"]
