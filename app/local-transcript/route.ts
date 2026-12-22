import { localVoice } from "../../lib/local-voice";
export function POST(req: Request) { return localVoice(req,"local-transcript"); }
