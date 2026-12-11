import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Reads the real tokens from globals.css so the test fails if a color changes
// and drops below WCAG 2.2 AA (docs/requirements/NON-FUNCTIONAL.md, D-19).
const css = readFileSync("src/app/globals.css", "utf8");
const block = css.match(/:root\s*\{([^}]*)\}/)?.[1] ?? "";

function token(name: string): string {
  const pattern = String.raw`--${name}:\s*(#[0-9a-fA-F]{6})\s*;`;
  const match = block.match(new RegExp(pattern));
  if (!match) throw new Error(`Token --${name} not found as a 6-digit hex in globals.css`);
  return match[1];
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT = 4.5; // WCAG 1.4.3, normal text
const UI = 3; // WCAG 1.4.11, UI components and graphical objects

const text: [string, string, string][] = [
  ["foreground", "background", "body text"],
  ["card-foreground", "card", "card text"],
  ["popover-foreground", "popover", "popover text"],
  ["muted-foreground", "background", "secondary text on background"],
  ["muted-foreground", "card", "secondary text on card"],
  ["muted-foreground", "muted", "secondary text on muted surface"],
  ["primary-foreground", "primary", "primary button label"],
  ["secondary-foreground", "secondary", "secondary button label"],
  ["accent-foreground", "accent", "accent text"],
  ["info-foreground", "info", "info button label"],
  ["success-foreground", "success", "success button label"],
  ["primary-text", "background", "purple text on background"],
  ["primary-text", "card", "purple text on card"],
  ["destructive", "background", "error text on background"],
  ["destructive", "card", "error text on card"],
  // Direction C
  ["primary-text", "muted", "purple text on muted surface"],
  ["info", "background", "info text (status badges) on background"],
  ["info", "card", "info text on card"],
  ["info", "muted", "info text on muted surface"],
  ["success", "background", "success text (status badges) on background"],
  ["success", "card", "success text on card"],
  ["success", "muted", "success text on muted surface"],
  ["destructive", "muted", "error text on muted surface"],
  ["lime-foreground", "lime", "text on the lime highlight"],
  ["foreground", "cream", "body text on the vitrine background"],
  ["muted-foreground", "cream", "secondary text on the vitrine background"],
  ["primary-text", "cream", "purple text on the vitrine background"],
];

const ui: [string, string, string][] = [
  ["ring", "background", "focus ring on background"],
  ["ring", "card", "focus ring on card"],
  ["input", "background", "input border on background"],
  ["input", "card", "input border on card"],
  ["primary", "background", "primary control against background"],
  ["primary", "card", "primary control against card"],
];

describe("design tokens meet WCAG 2.2 AA", () => {
  it.each(text)("%s on %s is at least 4.5:1 (%s)", (fg, bg) => {
    expect(contrast(token(fg), token(bg))).toBeGreaterThanOrEqual(TEXT);
  });

  it.each(ui)("%s against %s is at least 3:1 (%s)", (fg, bg) => {
    expect(contrast(token(fg), token(bg))).toBeGreaterThanOrEqual(UI);
  });

  it("keeps the approved brand colors", () => {
    expect(token("ink").toLowerCase()).toBe("#101326");
    expect(token("primary").toLowerCase()).toBe("#7657f6");
    expect(token("brand-purple").toLowerCase()).toBe("#7657f6");
    expect(token("brand-blue").toLowerCase()).toBe("#3995ff");
    expect(token("brand-green").toLowerCase()).toBe("#32c98a");
  });

  it("uses the direction C highlight and keeps ink as the text color", () => {
    expect(token("lime").toLowerCase()).toBe("#c6f432");
    expect(token("foreground").toLowerCase()).toBe(token("ink").toLowerCase());
  });
});
