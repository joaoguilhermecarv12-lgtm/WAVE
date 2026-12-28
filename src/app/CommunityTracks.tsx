import { useEffect, useState } from "react";
import { usePlayer } from "./PlayerProvider";
import { useUI } from "./UIProvider";
import { SectionTitle } from "./Media";
import { searchScore } from "./searchMatching";

type Entry = { id: string; title: string; artist: string; cover_url: string; source_type: string; posted_by: string };
export function CommunityTracks({ query = "" }: { query?: string }) {
  const [rows, setRows] = useState<Entry[]>([]);
  const player = usePlayer(), ui = useUI();
  useEffect(() => {
    let active = true;
    const load = () => fetch("/api/tracks").then(r => r.ok ? r.json() : []).then(data => {
      if (active) setRows(Array.isArray(data) ? data : []);
    }).catch(() => {});
    void load(); window.addEventListener("wave-community-updated", load);
    return () => { active = false; window.removeEventListener("wave-community-updated", load); };
  }, []);
  const visible = rows.filter(r => !query || Number.isFinite(searchScore(query, r.title, r.artist)));
  if (!visible.length) return null;
  return <section><SectionTitle title="Músicas da comunidade" action={<button className="section-link" onClick={ui.community}>Adicionar música</button>} />
    <div className="community-list">{visible.map(row => <div className="community-row" key={row.id}>
      {row.cover_url && <img src={row.cover_url} alt="" />}
      <span><strong>{row.title}</strong><small>{row.artist} · Postado por {row.posted_by || "Anônimo"}</small></span>
      {row.source_type === "upload" ? <button className="aura-pill" onClick={() => player.play(`supabase:${row.id}`)}>Reproduzir</button> : <small>Link do YouTube</small>}
    </div>)}</div>
  </section>;
}
