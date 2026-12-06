import { Moon, Sun } from "lucide-react";
import { useEffect, useLayoutEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type Theme = "light" | "dark";
const storageKey = "pdf-workbench-theme";
const systemQuery = "(prefers-color-scheme: dark)";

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

  function toggleTheme() {
    const theme = dark ? "light" : "dark";
    setPreference(theme);
    try {
      localStorage.setItem(storageKey, theme);
    } catch {
      // The toggle still works for the current page without storage.
    }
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
