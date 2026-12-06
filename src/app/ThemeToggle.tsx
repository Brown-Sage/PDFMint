import { Moon, Sun } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";

type Theme = "light" | "dark";
const storageKey = "pdf-workbench-theme";
const systemQuery = "(prefers-color-scheme: dark)";
const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

function readPreference(): Theme | null {
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // Follow the system preference when storage is unavailable.
  }
  return null;
}

export function ThemeToggle() {
  const [preference, setPreference] = useState(readPreference);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(systemQuery).matches);
  const revealRunning = useRef(false);
  const dark = preference === null ? systemDark : preference === "dark";

  useEffect(() => {
    if (preference !== null) return;
    const media = window.matchMedia(systemQuery);
    const update = () => setSystemDark(media.matches);
    media.addEventListener("change", update);
    update();
    return () => media.removeEventListener("change", update);
  }, [preference]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", dark);
    const background = getComputedStyle(root).getPropertyValue("--background").trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", background);
  }, [dark]);

  function toggleTheme(event: MouseEvent<HTMLButtonElement>) {
    if (revealRunning.current) return;
    const theme = dark ? "light" : "dark";

    function apply() {
      setPreference(theme);
      try {
        localStorage.setItem(storageKey, theme);
      } catch {
        // The toggle still works for the current page without storage.
      }
    }

    if (!document.startViewTransition || window.matchMedia(reducedMotionQuery).matches) {
      apply();
      return;
    }

    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    const radius = Math.ceil(Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)));
    const root = document.documentElement;

    root.style.setProperty("--theme-reveal-x", `${x}px`);
    root.style.setProperty("--theme-reveal-y", `${y}px`);
    root.style.setProperty("--theme-reveal-radius", `${radius}px`);
    root.dataset.themeReveal = "";
    revealRunning.current = true;

    function finish() {
      revealRunning.current = false;
      delete root.dataset.themeReveal;
      root.style.removeProperty("--theme-reveal-x");
      root.style.removeProperty("--theme-reveal-y");
      root.style.removeProperty("--theme-reveal-radius");
    }

    // The new snapshot must include both the root theme class and the updated icon.
    const transition = document.startViewTransition(() => flushSync(apply));
    void transition.ready.catch(() => undefined);
    void transition.finished.then(finish, finish);
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="icon-lg"
      aria-label="Dark mode"
      aria-pressed={dark}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={toggleTheme}
    >
      {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </Button>
  );
}
