CREATE TABLE public.tg_users (
  telegram_id bigint PRIMARY KEY,
  first_name text NOT NULL DEFAULT '',
  username text,
  is_premium boolean NOT NULL DEFAULT false,
  premium_until timestamptz,
  is_blocked boolean NOT NULL DEFAULT false,
  state jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_active_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tg_users_created_at_idx ON public.tg_users (created_at DESC);
CREATE INDEX tg_users_last_active_idx ON public.tg_users (last_active_at DESC);

CREATE TABLE public.tg_admins (
  telegram_id bigint PRIMARY KEY,
  role text NOT NULL DEFAULT 'admin',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.tg_updates (
  update_id bigint PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.creations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  telegram_id bigint NOT NULL,
  kind text NOT NULL,
  title text NOT NULL DEFAULT '',
  content text,
  file_id text,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_favorite boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX creations_user_created_idx ON public.creations (telegram_id, created_at DESC);
CREATE INDEX creations_created_idx ON public.creations (created_at DESC);

CREATE TABLE public.templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  is_premium boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX templates_category_idx ON public.templates (category, created_at);

CREATE TABLE public.favorite_templates (
  telegram_id bigint NOT NULL,
  template_id uuid NOT NULL REFERENCES public.templates(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (telegram_id, template_id)
);
CREATE INDEX favorite_templates_template_idx ON public.favorite_templates (template_id);

CREATE TABLE public.bot_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL
);

CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  telegram_id bigint NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'UZS',
  status text NOT NULL DEFAULT 'pending',
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payments_user_idx ON public.payments (telegram_id, created_at DESC);

GRANT ALL ON public.tg_users, public.tg_admins, public.tg_updates, public.creations, public.templates, public.favorite_templates, public.bot_settings, public.payments TO service_role;

ALTER TABLE public.tg_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tg_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tg_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorite_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

INSERT INTO public.tg_admins (telegram_id, role) VALUES (8350476303, 'super_admin');
INSERT INTO public.bot_settings (key, value) VALUES ('free_daily_limit', '3'::jsonb);

INSERT INTO public.templates (category, title, body, is_premium) VALUES
('Tug‘ilgan kun', 'Samimiy tilak', 'Hurmatli {ism}! Tug‘ilgan kuningiz muborak bo‘lsin! Sizga mustahkam sog‘liq, uzoq umr, oilaviy baxt va barcha ezgu niyatlaringiz ro‘yobini tilayman. Har bir kuningiz quvonch va omadga to‘la bo‘lsin!', false),
('Tug‘ilgan kun', 'Do‘stga', 'Qadrdon do‘stim {ism}! Tug‘ilgan kuning bilan chin dildan tabriklayman. Yoningda doim sodiq do‘stlar, yuragingda esa cheksiz shijoat bo‘lsin. Orzularing sari dadil qadam tashla!', false),
('Tug‘ilgan kun', 'Onajonga', 'Mehribon onajonim {ism}! Tug‘ilgan kuningiz muborak! Sizning duolaringiz bizning eng katta boyligimiz. Alloh sizga uzoq umr, sihat-salomatlik va farzandlaringiz rohatini ko‘rishni nasib etsin.', false),
('To‘y', 'Yosh kelin-kuyovga', 'Aziz {ism}! To‘yingiz muborak bo‘lsin! Bir-biringizga suyanch va tayanch bo‘ling, xonadoningizdan mehr-oqibat, baraka va farzandlar kulgusi arimasin. Qo‘sha qaringlar!', false),
('To‘y', 'Milliy uslubda', 'Hurmatli {ism}! Bugungi qutlug‘ kunda sizlarni chin qalbimizdan muborakbod etamiz. Ota-onangiz duosi, yaqinlaringiz mehri hamisha hamrohingiz bo‘lsin. Uyingiz to‘y-tomoshalardan bo‘shamasin!', true),
('Yangi yil', 'Yangi yil tilagi', 'Aziz {ism}! Yangi yilingiz muborak! Kirib kelayotgan yil xonadoningizga tinchlik, sog‘lik, baraka va ko‘plab quvonchli lahzalar olib kelsin. Barcha orzularingiz ushalsin!', false),
('Navro‘z', 'Navro‘z muborak', 'Hurmatli {ism}! Navro‘zi olam muborak bo‘lsin! Bahor bilan birga hayotingizga yangilanish, qalbingizga yorug‘lik, dasturxoningizga baraka kirib kelsin.', false),
('Hayit', 'Ramazon hayiti', 'Assalomu alaykum, {ism}! Ramazon hayiti muborak bo‘lsin! Tutgan ro‘zalaringiz, qilgan duolaringiz ijobat bo‘lsin. Xonadoningizga tinchlik va xotirjamlik tilayman.', false),
('Hayit', 'Qurbon hayiti', 'Assalomu alaykum, {ism}! Qurbon hayiti muborak! Alloh ezgu amallaringizni qabul aylasin, oilangizga sog‘lik, rizq-u baraka ato etsin.', false),
('Sevgi', 'Sevgi izhori', 'Jonim {ism}! Sen hayotimga kirgan kundan boshlab har bir tongim yorug‘roq, har bir kunim mazmunliroq. Yoningda bo‘lish — men uchun eng katta baxt.', false),
('Sevgi', 'Sog‘inch', '{ism}, seni juda sog‘indim. Qayerda bo‘lmay, xayolim senda. Tezroq ko‘rishish, kulgingni eshitish — hozirgi eng katta orzuim.', true),
('Ustozlar kuni', 'Ustozga ehtirom', 'Hurmatli ustoz {ism}! Kasb bayramingiz muborak bo‘lsin! Bergan bilimingiz va sabr-toqatingiz uchun cheksiz minnatdormiz. Sizga sog‘lik va ijodiy zafarlar tilaymiz.', false),
('Onalar kuni', 'Onalar bayrami', 'Mehribonim {ism}! 8-mart bayramingiz muborak! Siz bizning hayotimizdagi eng aziz insonsiz. Doim sog‘ bo‘ling, yuzingizdan tabassum arimasin.', false),
('Yangi uy', 'Uy muborak', 'Hurmatli {ism}! Yangi uyingiz muborak bo‘lsin! Bu xonadonga faqat xursandchilik, tinchlik va baraka kirsin. Uyingiz mehmonlardan, dasturxoningiz noz-ne’matlardan bo‘shamasin.', false);