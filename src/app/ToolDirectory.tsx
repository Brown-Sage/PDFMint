import { ArrowUpRight, Search, SearchX, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToolIcon } from "./ToolIcon";
import { pagePath, toolGroups, tools } from "./tools";

const directory = toolGroups.map(({ title, ids }) => ({
  title,
  entries: ids.map((id) => {
    const { title: name, description } = tools[id];
    return { id, name, description, searchText: `${name} ${description} ${title}`.toLowerCase() };
  }),
}));

function toolCount(count: number) {
  return `${count} ${count === 1 ? "tool" : "tools"}`;
}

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
    <div className="directory">
      <div className="directory-header">
        <h2 id="tools-title">Tool directory</h2>
      </div>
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
      <nav id="tool-results" aria-labelledby="tools-title">
        {groups.map(({ title, entries }) => (
          <section className="tool-group" aria-label={title} key={title}>
            <div className="tool-group-heading">
              <h3>{title}</h3>
              <span>{toolCount(entries.length)}</span>
            </div>
            <ul>
              {entries.map(({ id, name, description }) => (
                <li key={id}>
                  <a className="tool-link" href={`./${pagePath(id)}`}>
                    <ToolIcon tool={id} />
                    <span className="tool-copy">
                      <strong>{name}</strong>
                      <span>{description}</span>
                    </span>
                    <ArrowUpRight className="tool-arrow" size={17} aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {!groups.length && (
          <div className="tool-search-empty">
            <SearchX size={27} aria-hidden="true" />
            <p className="font-semibold">No tools found</p>
            <p className="panel-note">Try a tool name or an action like “rotate” or “compress”.</p>
          </div>
        )}
      </nav>
    </div>
  );
}
