import { information, repository, type InfoPage } from "./information.ts";

export function SiteFooter({ current }: { current?: InfoPage }) {
  return (
    <footer className="shell home-footer">
      <nav aria-label="Site information">
        {information.map((page) => (
          <a key={page.slug} href={`./${page.slug}/`} aria-current={page === current ? "page" : undefined}>{page.label}</a>
        ))}
      </nav>
      <a href={repository}>Source on GitHub</a>
    </footer>
  );
}

export function SiteInfo({ page }: { page: InfoPage }) {
  return (
    <main className="shell info-page">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <a href="./">PDF tools</a><span aria-hidden="true">/</span><span aria-current="page">{page.label}</span>
      </nav>
      <article>
        <h1 tabIndex={-1}>{page.title}</h1>
        <p>{page.description}</p>
        {page.sections.map(([heading, body]) => (
          <section key={heading}><h2>{heading}</h2><p>{body}</p></section>
        ))}
        <a href={page.action[1]}>{page.action[0]}</a>
      </article>
    </main>
  );
}
