export type Lang = "uk" | "ru";
export interface User {
  id: string;
  name: string;
  email: string;
  role: "owner" | "manager";
  active: boolean;
}
export interface Price {
  category: string;
  id: string;
  name: string;
  nameRU: string;
  unit: string;
  cents: number;
  areaMM2: number;
  lengthMM: number;
  source: string;
  checked: string;
  approximate: boolean;
}
export interface ModuleTemplate {
  id: string;
  name: string;
  nameRU: string;
  width: number;
  height: number;
  depth: number;
  shelves: number;
  doors: number;
  drawers: number;
}
export interface Package {
  id: string;
  name: string;
  nameRU: string;
  board: string;
  facade: string;
  hinge: string;
  slide: string;
  counter: string;
}
export interface Settings {
  version: number;
  workshop: string;
  phone: string;
  email: string;
  address: string;
  details: string;
  wasteBP: number;
  markupBP: number;
  rangeBP: number;
  prices: Price[];
  templates: ModuleTemplate[];
  packages: Package[];
  telegramChat: string;
  telegramEnabled: boolean;
}
export interface Brief {
  kind: "kitchen" | "wardrobe";
  layout: string;
  width: number;
  side: number;
  height: number;
  depth: number;
  upper: boolean;
  tall: number;
  drawers: number;
  shelves: number;
  doorType: string;
  tier: string;
  budgetCents: number;
  notes: string;
}
export interface LeadInput {
  name: string;
  phone: string;
  email: string;
  language: Lang;
  brief: Brief;
  requestId: string;
}
export interface Module {
  id: string;
  template: string;
  width: number;
  height: number;
  depth: number;
  shelves: number;
  doors: number;
  drawers: number;
  sliding: boolean;
  counter: boolean;
}
export interface Adjustment {
  label: string;
  cents: number;
  reason: string;
}
export interface VariantInput {
  id: string;
  modules: Module[];
  package: Package;
  deliveryCents: number;
  discountCents: number;
  adjustments: Adjustment[];
}
export interface Line {
  label: string;
  labelRU: string;
  unit: string;
  quantity: string;
  unitCents: number;
  totalCents: number;
  priceId: string;
}
export interface Calculation {
  input: VariantInput;
  lines: Line[];
  costCents: number;
  markupCents: number;
  totalCents: number;
  wasteBP: number;
  markupBP: number;
}
export interface Estimate {
  supported: boolean;
  minCents: number;
  maxCents: number;
  assumptions: string[];
  assumptionsRU: string[];
}
export interface Event {
  at: string;
  actor: string;
  text: string;
  textRU: string;
}
export interface Photo {
  id: string;
  name: string;
  mime: string;
}
export interface Order {
  demo?: boolean;
  id: string;
  number: number;
  version: number;
  name: string;
  phone: string;
  email: string;
  language: Lang;
  brief: Brief;
  estimate: Estimate;
  status: string;
  assignee: string;
  createdAt: string;
  updatedAt: string;
  events: Event[];
  photos: Photo[];
  revision: number;
  variants: Calculation[];
}
export interface Terms {
  language: Lang;
  leadTime: string;
  payment: string;
  validDays: number;
  note: string;
}
export interface Revision {
  id: string;
  number: number;
  orderId: string;
  createdAt: string;
  actor: string;
  formulaVersion: string;
  settings: Settings;
  order: Order;
  variants: Calculation[];
  terms: Terms;
}
