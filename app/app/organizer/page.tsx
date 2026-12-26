"use client";
import {Assignment} from "@/components/Assignment";
import {useState} from "react";
import {ArrowRight, Upload} from "lucide-react";
import {useContext} from "react";
import {WorkProfile} from "@/components/WorkerGuide";
import {practiceFor,compilePack,organizerPacks,type Pack} from "@/lib/organizer";
import "./organizer.css";

function download(name: string, data: unknown) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  a.download = name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export default function Organizer() {
  const role=useContext(WorkProfile)?.profession;
  const first=practiceFor(role || "");
  const [bot,setBot]=useState("");
  const [selected, choose] = useState<Pack>(),
    [error, tell] = useState("");
  async function read(file: File) {
    tell("");
    try {
      if (file.size > 150000) throw Error("Choose a JSON file under 150 KB.");
      const pack = compilePack(JSON.parse(await file.text()));
      choose(pack);
    } catch (e) {
      tell(e instanceof Error ? e.message : "Could not read this pack.");
    }
  }
  return (
    <div className="org">
      {selected ? (
        <Assignment pack={selected} bot={bot} back={() => {setBot("");choose(undefined)}} />
      ) : (
        <>
          <small>FIELD WORKSPACE</small>
          <h1>Task packs</h1>
          <p>
            Choose a checklist. Your progress is saved on this device after each
            step.
          </p>
          {[first,...organizerPacks.filter(p=>p!==first)].map((p) => (
            <section key={p.id}>
              <small>
                {p.synthetic ? "PRACTICE · " : ""}
                {p.organizer} · v{p.version}
              </small>
              <h2>{p.title}</h2>
              <p>
                {p.steps.length} step{p.steps.length === 1 ? "" : "s"} · {p.fields.length} field{p.fields.length === 1 ? "" : "s"} ·{" "}
                {p.calculations.length} calculation{p.calculations.length === 1 ? "" : "s"}
              </p>
              <div className="orgActions">
                {["Mira","Arin"].map(name=><button key={name} className="primaryPack" onClick={()=>{setBot(name);choose(p)}}>Talk to {name}</button>)}
                <button onClick={() => choose(p)}>
                  Open task <ArrowRight size={17} />
                </button>
                <button onClick={() => download(p.id, p.config)}>
                  Download pack
                </button>
              </div>
            </section>
          ))}
          <details>
            <summary>Test a different checklist</summary>
            <p>
              Download the example, edit its JSON and import one pack. Imported
              tasks run in memory only. Export your report before leaving.
              Shared review requires registration.
            </p>
            <label className="orgFile">
              <Upload size={18} />
              Import JSON
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void read(file);
                  e.target.value = "";
                }}
              />
            </label>
            {error && <p role="alert">{error}</p>}
          </details>
        </>
      )}
    </div>
  );
}
