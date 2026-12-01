import ar from "../src/i18n/ar.json";
import en from "../src/i18n/en.json";
import { formatNumber } from "../src/i18n";

test("Arabic and English contain every message and interpolation variable", () => {
  expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
  const placeholders = (value: string) =>
    [...value.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((match) => match[1]).sort();
  for (const key of Object.keys(en) as (keyof typeof en)[]) {
    expect(ar[key].trim()).not.toBe("");
    expect(en[key].trim()).not.toBe("");
    expect(placeholders(ar[key])).toEqual(placeholders(en[key]));
  }
});

test("quantities use Arabic-Indic digits in Arabic", () => {
  expect(formatNumber(24, "ar")).toBe("٢٤");
  expect(formatNumber(24, "en")).toBe("24");
});
