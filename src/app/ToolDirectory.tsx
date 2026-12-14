import { Search, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { directory, DirectoryResults, toolCount } from "./DirectoryResults";

export function ToolDirectory() {
  const [query, setQuery] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const terms = query.toLowerCase().match(/\S+/g);
  const groups = terms ? directory.flatMap(({ title, entries }) => {
    const matches = entries.filter(({ searchText }) => terms.every((term) => searchText.includes(term)));
    return matches.length ? [{ title, entries: matches }] : [];
  }) : directory;
  const count = groups.reduce((total, group) => total + group.entries.length, 0);

  function clearSearch() {
    setQuery("");
    searchInput.current?.focus();
  }

  return (
    <>
      <div className="tool-search" role="search" aria-label="Tool directory">
        <div className="tool-search-control">
          <Search className="tool-search-icon" size={19} aria-hidden="true" />
          <Input ref={searchInput} type="search" aria-label="Search tools" aria-controls="tool-results"
            placeholder="Search tools…" autoComplete="off" spellCheck={false} value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Escape" && query) clearSearch(); }} />
          {query && <Button className="tool-search-clear" type="button" variant="ghost" size="icon-sm"
            aria-label="Clear search" onClick={clearSearch}><X aria-hidden="true" /></Button>}
        </div>
        <p className="tool-search-count" role="status">{toolCount(count)}</p>
      </div>
      <DirectoryResults groups={groups} />
    </>
  );
}
