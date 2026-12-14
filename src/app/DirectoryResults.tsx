import { ArrowUpRight, SearchX } from "lucide-react";
import { ToolIcon } from "./ToolIcon.tsx";
import { pagePath, toolGroups, tools } from "./tools.ts";

export const directory = toolGroups.map(({ title, ids }) => ({
  title,
  entries: ids.map((id) => {
    const { title: name, description } = tools[id];
    return { id, name, description, searchText: `${name} ${description} ${title}`.toLowerCase() };
  }),
}));

export function toolCount(count: number) {
  return `${count} ${count === 1 ? "tool" : "tools"}`;
}

export function DirectoryResults({ groups = directory }: { groups?: typeof directory }) {
  return (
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
  );
}
