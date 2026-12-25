// O'zbek lotin yozuvini kirillga o'girish.
const APOS = "['’‘ʻʼ`]";

const PAIRS: [RegExp, string][] = [
  [new RegExp(`o${APOS}`, "g"), "ў"], [new RegExp(`O${APOS}`, "g"), "Ў"],
  [new RegExp(`g${APOS}`, "g"), "ғ"], [new RegExp(`G${APOS}`, "g"), "Ғ"],
  [/sh/g, "ш"], [/Sh|SH/g, "Ш"], [/ch/g, "ч"], [/Ch|CH/g, "Ч"],
  [/yo/g, "ё"], [/Yo|YO/g, "Ё"], [/yu/g, "ю"], [/Yu|YU/g, "Ю"], [/ya/g, "я"], [/Ya|YA/g, "Я"],
  [/ye/g, "е"], [/Ye|YE/g, "Е"],
  [/(^|[^A-Za-zА-Яа-яЎўҚқҒғҲҳ])e/g, "$1э"], [/(^|[^A-Za-zА-Яа-яЎўҚқҒғҲҳ])E/g, "$1Э"],
  [new RegExp(APOS, "g"), "ъ"],
];

const SINGLE: Record<string, string> = {
  a: "а", b: "б", d: "д", e: "е", f: "ф", g: "г", h: "ҳ", i: "и", j: "ж", k: "к", l: "л",
  m: "м", n: "н", o: "о", p: "п", q: "қ", r: "р", s: "с", t: "т", u: "у", v: "в", x: "х",
  y: "й", z: "з", c: "с", w: "в",
};

export function toCyrillic(input: string): string {
  let out = input;
  for (const [re, to] of PAIRS) out = out.replace(re, to);
  return out.replace(/[A-Za-z]/g, (ch) => {
    const lower = SINGLE[ch.toLowerCase()];
    if (!lower) return ch;
    return ch === ch.toLowerCase() ? lower : lower.toUpperCase();
  });
}
