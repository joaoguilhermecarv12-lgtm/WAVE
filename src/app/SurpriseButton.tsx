import { Shuffle } from "lucide-react";
import { useLibrary } from "./LibraryProvider";
import { usePlayer } from "./PlayerProvider";

export function SurpriseButton() {
  const { library, ready, notify } = useLibrary();
  const player = usePlayer();
  function play() {
    if (!ready) { notify("A biblioteca ainda está carregando."); return; }
    if (!library.tracks.length) { notify("Importe músicas para usar a descoberta surpresa."); return; }
    const recent = new Set(library.history.slice(0, 5));
    if (player.current) recent.add(player.current.id);
    let choices = library.tracks.filter(t => !recent.has(t.id));
    if (!choices.length) choices = library.tracks.filter(t => t.id !== player.current?.id);
    if (!choices.length) choices = library.tracks;
    const picked = choices[Math.floor(Math.random() * choices.length)];
    player.play(picked.id, [picked.id, ...library.tracks.filter(t => t.id !== picked.id).map(t => t.id)]);
  }
  return <button className="surprise-glass" onClick={play}><Shuffle size={17} /> Surpreender</button>;
}
