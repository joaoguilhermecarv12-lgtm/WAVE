import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import { usePlayer } from "./PlayerProvider";
import { useUI } from "./UIProvider";
import { SectionTitle } from "./Media";
import { searchScore } from "./searchMatching";
import { art } from "./types";

type Entry = { id: string; title: string; artist: string; album?: string; duration?: number; cover_url: string; source_type: string; youtube_id?: string; posted_by: string };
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
  const playRow = (row: Entry) => {
    if (row.source_type === "youtube" && row.youtube_id) {
      player.playExternal({
        id: `youtube:${row.youtube_id}`,
        title: row.title,
        artist: row.artist,
        album: row.album || "YouTube",
        duration: row.duration || 0,
        cover: row.cover_url || `https://img.youtube.com/vi/${row.youtube_id}/hqdefault.jpg`,
        addedAt: Date.now(),
        youtubeId: row.youtube_id,
        sourceType: "youtube",
      });
      return;
    }
    player.playExternal({
      id: `supabase:${row.id}`,
      title: row.title,
      artist: row.artist,
      album: row.album || "Comunidade",
      duration: row.duration || 0,
      cover: row.cover_url || art(1),
      addedAt: Date.now(),
      sourceType: "supabase",
    });
  };
  return <section><SectionTitle title="Músicas da comunidade" action={<button className="section-link" onClick={ui.community}>Adicionar música</button>} />
    <div className="community-list">{visible.map(row => <div className="community-row" key={row.id}>
      {row.cover_url && <img src={row.cover_url} alt="" />}
      <span><strong>{row.title}</strong><small>{row.artist} · {row.source_type === "youtube" ? "YouTube" : "Comunidade"} · {row.posted_by || "Anônimo"}</small></span>
      {(row.source_type === "upload" || (row.source_type === "youtube" && row.youtube_id)) && (
        <button className="aura-pill" onClick={() => playRow(row)}><Play size={14} fill="currentColor" /> Reproduzir</button>
      )}
    </div>)}</div>
  </section>;
}
