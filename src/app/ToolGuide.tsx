import { guides } from "./guides/index.ts";
import { pagePath, tools, type Tool } from "./tools.ts";

export function ToolGuide({ tool }: { tool: Tool }) {
  const { howTo, steps, note, faq, related } = guides[tool];
  return (
    <div className="tool-guide">
      <section>
        <h2>{howTo}</h2>
        <ol>
          {steps.map((step) => <li key={step}>{step}</li>)}
        </ol>
        <p className="guide-note">{note}</p>
      </section>
      <div>
        <section>
          <h2>Frequently asked questions</h2>
          {faq.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </section>
        <nav aria-label="Related tools">
          <h2>Related tools</h2>
          {related.map((id) => <a key={id} href={`./${pagePath(id)}`}>{tools[id].title}</a>)}
        </nav>
      </div>
    </div>
  );
}
