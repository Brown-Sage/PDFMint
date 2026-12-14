import type { Tool } from "../tools.ts";
import { conversionGuides } from "./convert.ts";
import { editGuides } from "./edit.ts";
import { pageGuides } from "./pages.ts";
import { securityGuides } from "./security.ts";

type Question = readonly [question: string, answer: string];

interface Guide {
  intro: string;
  howTo: string;
  steps: readonly [string, string, string];
  note: string;
  faq: readonly [Question, Question];
  related: readonly [Tool, Tool, Tool];
}

export const guides: Record<Tool, Guide> = {
  ...pageGuides,
  ...conversionGuides,
  ...editGuides,
  ...securityGuides,
};
