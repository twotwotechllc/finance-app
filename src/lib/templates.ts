/** Starter budget templates offered in the welcome setup. Names exist in each app language. */

export type Lang = "en" | "sq";
type Name = Record<Lang, string>;
type Group = { name: Name; categories: Name[] };

const n = (en: string, sq: string): Name => ({ en, sq });

/** The envelope used for money lent to / borrowed from people. */
export const LENDING = n("Lending & borrowing", "Hua dhënë & marrë");
export const LOANS = n("Loan payments", "Pagesa kredie");

const MINIMAL: Group[] = [
  { name: n("Essentials", "Bazat"), categories: [n("Housing", "Banimi"), n("Bills & utilities", "Faturat"), n("Groceries", "Ushqimore"), n("Transport", "Transporti")] },
  { name: n("Life", "Jeta"), categories: [n("Fun & eating out", "Argëtim & restorante"), n("Other spending", "Shpenzime të tjera")] },
  { name: n("Savings & debts", "Kursime & borxhe"), categories: [n("Savings", "Kursime"), LOANS, LENDING] },
];

const STANDARD: Group[] = [
  {
    name: n("Bills", "Faturat"),
    categories: [n("Rent / Mortgage", "Qiraja / Hipoteka"), n("Electricity & heating", "Rryma & ngrohja"), n("Water & waste", "Uji & mbeturinat"), n("Phone & Internet", "Telefoni & interneti"), n("Subscriptions", "Abonimet"), n("Insurance", "Sigurimet")],
  },
  {
    name: n("Everyday", "Përditshmëria"),
    categories: [n("Groceries", "Ushqimore"), n("Fuel & transport", "Karburanti & transporti"), n("Eating out", "Restorante & kafe"), n("Household", "Shtëpia"), n("Personal care", "Kujdesi personal"), n("Clothing", "Veshjet"), n("Health", "Shëndeti")],
  },
  {
    name: n("Goals", "Qëllimet"),
    categories: [n("Emergency fund", "Fondi emergjent"), n("Vacation", "Pushimet"), n("Gifts & holidays", "Dhurata & festa"), n("Car maintenance", "Mirëmbajtja e veturës")],
  },
  { name: n("Debts", "Borxhet"), categories: [LOANS, n("Credit card", "Kartela krediti"), LENDING] },
];

const DETAILED: Group[] = [
  {
    name: n("Housing", "Banimi"),
    categories: [n("Rent / Mortgage", "Qiraja / Hipoteka"), n("Repairs & maintenance", "Riparime & mirëmbajtje"), n("Furniture", "Mobilje"), n("Home insurance", "Sigurimi i shtëpisë")],
  },
  {
    name: n("Utilities", "Shërbimet"),
    categories: [n("Electricity", "Rryma"), n("Heating", "Ngrohja"), n("Water", "Uji"), n("Waste", "Mbeturinat"), n("Phone", "Telefoni"), n("Internet & TV", "Interneti & TV")],
  },
  {
    name: n("Food", "Ushqimi"),
    categories: [n("Groceries", "Ushqimore"), n("Restaurants", "Restorante"), n("Coffee & snacks", "Kafe & ushqime të lehta"), n("Food delivery", "Porosi ushqimi")],
  },
  {
    name: n("Transport", "Transporti"),
    categories: [n("Fuel", "Karburanti"), n("Public transport & taxi", "Transport publik & taksi"), n("Car maintenance", "Mirëmbajtja e veturës"), n("Car insurance & registration", "Sigurimi & regjistrimi i veturës"), n("Parking & tolls", "Parkimi & pagesat rrugore")],
  },
  {
    name: n("Personal", "Personale"),
    categories: [n("Clothing & shoes", "Veshje & këpucë"), n("Personal care", "Kujdesi personal"), n("Health & pharmacy", "Shëndeti & barnat"), n("Sports & fitness", "Sporti & fitnesi"), n("Education", "Edukimi"), n("Hobbies", "Hobi")],
  },
  {
    name: n("Family & social", "Familja & shoqëria"),
    categories: [n("Kids", "Fëmijët"), n("Gifts", "Dhurata"), n("Celebrations & weddings", "Festa & dasma"), n("Charity", "Bamirësi"), n("Pets", "Kafshët shtëpiake")],
  },
  {
    name: n("Subscriptions & fun", "Abonime & argëtim"),
    categories: [n("Streaming & apps", "Streaming & aplikacione"), n("Going out", "Daljet"), n("Travel", "Udhëtimet"), n("Books & games", "Libra & lojëra")],
  },
  {
    name: n("Savings & goals", "Kursime & qëllime"),
    categories: [n("Emergency fund", "Fondi emergjent"), n("Vacation", "Pushimet"), n("New car", "Veturë e re"), n("Home down payment", "Kapari për shtëpi"), n("Investing", "Investime")],
  },
  {
    name: n("Debts & taxes", "Borxhe & taksa"),
    categories: [LOANS, n("Credit card", "Kartela krediti"), LENDING, n("Taxes & fees", "Taksa & tarifa"), n("Bank fees", "Tarifat bankare")],
  },
];

export const TEMPLATES = { minimal: MINIMAL, standard: STANDARD, detailed: DETAILED, empty: [] as Group[] };
export type TemplateKey = keyof typeof TEMPLATES;

export function templateSize(key: TemplateKey) {
  const g = TEMPLATES[key];
  return { groups: g.length, categories: g.reduce((s, x) => s + x.categories.length, 0) };
}

export function templateGroups(key: TemplateKey, lang: Lang) {
  return TEMPLATES[key].map((g) => ({ name: g.name[lang], categories: g.categories.map((c) => c[lang]) }));
}

export const LENDING_NAMES = [LENDING.en, LENDING.sq];

/** Focus areas chosen in the welcome setup; they decide what the overview shows first. */
export const FOCUS_AREAS = ["paycheck", "emergency", "debt", "save", "people", "spending"] as const;
export type FocusArea = (typeof FOCUS_AREAS)[number];
