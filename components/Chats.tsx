"use client";
import { useRef, useState } from "react";
import { chatDB, type Transcript } from "@/lib/idb";
import { MessagesSquare } from "lucide-react";
import "./chats.css";
export function Chats({
  name,
  topic,
  lines,
}: {
  name: string;
  topic: string;
  lines: string[];
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    id = useRef("");
  const [rows, list] = useState<Transcript[]>([]),
    [msg, status] = useState("");
  async function refresh() {
    try {
      list((await chatDB.list()).sort((a, b) => b.at - a.at));
    } catch {
      status("Unable to read chats on this device.");
    }
  }
  return (
    <>
      <button
        aria-label="Save chat and history"
        title="Save chat and history"
        onClick={() => {
          status("");
          dialog.current?.showModal();
          void refresh();
        }}
      >
        <MessagesSquare size={19} />
      </button>
      <dialog ref={dialog} className="chatArchive" aria-label="Saved chats">
        <button onClick={() => dialog.current?.close()}>Close</button>
        <h2>Saved chats</h2>
        <p>
          Text only, saved in this browser. Anyone with access to this workspace
          can read it.
        </p>
        <button
          disabled={!lines.length}
          onClick={async () => {
            try {
              id.current ||= crypto.randomUUID();
              await chatDB.save({
                id: id.current,
                name,
                topic,
                at: Date.now(),
                lines: [...lines],
              });
              status("Chat saved");
              await refresh();
            } catch {
              status("Could not save this chat.");
            }
          }}
        >
          Save chat
        </button>
        <p role="status">{msg}</p>
        {rows.map((row) => (
          <details key={row.id}>
            <summary>
              {row.name} · {row.topic} · {new Date(row.at).toLocaleString()}
            </summary>
            {row.lines.map((x, i) => (
              <p key={i}>{x}</p>
            ))}
            <button
              onClick={async () => {
                if (confirm("Delete this saved chat?"))
                  try {
                    await chatDB.remove(row.id);
                    status("Chat deleted");
                    await refresh();
                  } catch {
                    status("Could not delete chat.");
                  }
              }}
            >
              Delete chat
            </button>
          </details>
        ))}
      </dialog>
    </>
  );
}
