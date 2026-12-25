import { createFileRoute } from "@tanstack/react-router";
import { Gift, Heart, ImageIcon, Mic, PartyPopper, ScrollText, Send, Sparkles } from "lucide-react";

import { BOT_USERNAME } from "@/lib/bot/content";

const BOT_URL = `https://t.me/${BOT_USERNAME}`;

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "TABRIK AI — tabrik va taklifnoma Telegram boti" },
      { name: "description", content: "Yaqinlaringizni tabriklang: matnli, rasmli va ovozli tabriklar, to‘y va marosimlar uchun milliy hamda zamonaviy taklifnomalar — Telegram botda." },
      { property: "og:title", content: "TABRIK AI — tabrik va taklifnoma Telegram boti" },
      { property: "og:description", content: "Matnli, rasmli va ovozli tabriklar hamda to‘y taklifnomalari — bir necha daqiqada." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const FEATURES = [
  { icon: PartyPopper, title: "Tabriklar", text: "20 dan ortiq bayram uchun, kimga va qaysi uslubda bo‘lishini o‘zingiz tanlaysiz." },
  { icon: ScrollText, title: "To‘y taklifnomalari", text: "Milliy o‘zbekona, zamonaviy, premium, romantik va islomiy dizaynlar. Lotin va kirill." },
  { icon: ImageIcon, title: "Rasmli tabriklar", text: "Matn chiroyli dizaynga joylanadi. O‘z suratingizni ham qo‘shishingiz mumkin." },
  { icon: Mic, title: "Ovozli tabriklar", text: "O‘z ovozingiz bilan yoki sun’iy intellekt ovozida — erkak, ayol, yosh yoki katta yoshdagi." },
  { icon: Heart, title: "Sevgiga oid tabriklar", text: "Sevgi izhori, sog‘inch, xayrli tong — yurakdan chiqqan so‘zlar." },
  { icon: Gift, title: "Tayyor shablonlar", text: "Ismni yozing — tabrik tayyor. Yoqqanlarini sevimlilarga saqlang." },
];

const STEPS = [
  "Telegramda botni oching va «Start» tugmasini bosing.",
  "Menyudan kerakli bo‘limni tanlang.",
  "Bot bergan savollarga javob bering.",
  "Tayyor tabrik yoki taklifnomani yaqinlaringizga ulashing.",
];

function Index() {
  return (
    <main className="min-h-screen bg-background">
      <section className="ornament-bg bg-emerald-deep text-primary-foreground">
        <div className="mx-auto flex max-w-5xl flex-col items-center px-6 py-24 text-center sm:py-32">
          <span className="inline-flex items-center gap-2 rounded-full border border-gold/40 px-4 py-1.5 text-sm text-gold">
            <Sparkles className="size-4" aria-hidden /> Telegram bot
          </span>
          <h1 className="mt-8 font-display text-6xl font-semibold tracking-tight sm:text-8xl">
            TABRIK <span className="text-gold">AI</span>
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-primary-foreground/80 sm:text-xl">
            Yaqinlaringiz uchun samimiy tabriklar va to‘yingizga munosib taklifnomalar — bir necha daqiqada, o‘zbek tilida.
          </p>
          <a
            href={BOT_URL}
            target="_blank"
            rel="noreferrer"
            className="mt-10 inline-flex items-center gap-3 rounded-full bg-gold px-8 py-4 text-lg font-semibold text-gold-foreground shadow-lg transition-transform hover:scale-[1.03] focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden"
          >
            <Send className="size-5" aria-hidden /> Botni ochish
          </a>
          <p className="mt-4 text-sm text-primary-foreground/60">@{BOT_USERNAME}</p>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-6 py-20">
        <h2 className="text-center font-display text-4xl font-semibold text-foreground">Bot nimalar qila oladi</h2>
        <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="rounded-xl border border-border bg-card p-6">
              <span className="inline-flex size-11 items-center justify-center rounded-lg bg-primary text-gold">
                <Icon className="size-5" aria-hidden />
              </span>
              <h3 className="mt-4 text-lg font-semibold text-card-foreground">{title}</h3>
              <p className="mt-2 leading-relaxed text-muted-foreground">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-t border-border bg-secondary">
        <div className="mx-auto max-w-3xl px-6 py-20">
          <h2 className="text-center font-display text-4xl font-semibold text-foreground">Qanday ishlaydi</h2>
          <ol className="mt-10 space-y-4">
            {STEPS.map((step, i) => (
              <li key={step} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 rounded-xl bg-card p-5">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-gold font-display text-lg font-semibold text-gold-foreground">
                  {i + 1}
                </span>
                <span className="text-card-foreground">{step}</span>
              </li>
            ))}
          </ol>
          <div className="mt-10 text-center">
            <a
              href={BOT_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden"
            >
              <Send className="size-4" aria-hidden /> Telegramda boshlash
            </a>
          </div>
        </div>
      </section>

      <footer className="px-6 py-8 text-center text-sm text-muted-foreground">TABRIK AI · @{BOT_USERNAME}</footer>
    </main>
  );
}
