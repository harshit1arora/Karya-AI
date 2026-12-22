"""Local decoder regression tests. Do not load Whisper weights or call any API."""
import unittest
from unittest.mock import patch
from scripts import local_voice as voice


class LocalSpeechTests(unittest.TestCase):
    def test_regional_hint_never_forces_a_switch(self):
        p = {"ta": .53, "hi": .27, "en": .20}
        self.assertIsNone(voice.detected_language(p))
        self.assertEqual(voice.detected_language(p, "ta"), "ta")
        self.assertEqual(voice.detected_language({"pa": .83, "ta": .17}, "ta"), "pa")
        self.assertEqual(voice.detected_language({"en": .8, "ta": .2}, "ta"), "en")

    def test_number_requires_check_and_unit(self):
        words = [dict(word=w, conf=c) for w,c in zip("पांच हफ्ते हो गए".split(), [.55,1,1,1])]
        self.assertTrue(voice.tentative_duration(words))
        self.assertFalse(voice.confident_hindi("पांच हफ्ते हो गए", words))
        words[1]["conf"] = .7
        self.assertFalse(voice.tentative_duration(words))
        self.assertFalse(voice.confident_hindi("हाँ", [dict(word="हाँ", conf=.91)]))

    def test_explicit_languages_and_engine_fallback(self):
        with patch.object(voice, "hindi", True), patch.object(voice,"hindi_candidate",return_value=None) as fast, patch.object(voice,"whisper_turn",return_value={"text":"hello","language":"en"}):
            self.assertEqual(voice.recognize_turn(b"", "en")["text"],"hello")
            fast.assert_not_called()
            self.assertEqual(voice.recognize_turn(b"", "auto")["text"],"hello")


if __name__ == "__main__":
    unittest.main()
