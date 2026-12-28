import { LibraryProvider } from "./LibraryProvider";
import { PlayerProvider } from "./PlayerProvider";
import { UIProvider } from "./UIProvider";
import { Shell } from "./Shell";
import type { CatalogSource } from "./storage";
import { supabaseCatalog } from "./supabaseCatalog";

export function WaveApp({ catalog = supabaseCatalog }: { catalog?: CatalogSource }) {
  return <div className="wave-root"><LibraryProvider catalog={catalog}><PlayerProvider source={catalog}><UIProvider><Shell /></UIProvider></PlayerProvider></LibraryProvider></div>;
}
