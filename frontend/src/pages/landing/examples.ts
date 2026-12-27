import type { PriceLine } from "../../lib/conversations";
import type { LandingText } from "../../lib/i18n/landingFr";

export type BusinessId = keyof LandingText["business"];
type Tier = { from: number; price: number };
type Example = { quantity: number; tiers: Tier[]; extra: { quantity: number; price: number } };

export const EXAMPLES: Record<BusinessId, Example> = {
  print: {
    quantity: 500,
    tiers: [
      { from: 1, price: 30 },
      { from: 100, price: 24 },
      { from: 500, price: 18 },
    ],
    extra: { quantity: 200, price: 12 },
  },
  cleaning: {
    quantity: 12,
    tiers: [
      { from: 1, price: 4500 },
      { from: 4, price: 4000 },
      { from: 10, price: 3500 },
    ],
    extra: { quantity: 2, price: 5000 },
  },
  car: {
    quantity: 4,
    tiers: [
      { from: 1, price: 7000 },
      { from: 3, price: 6000 },
      { from: 7, price: 5200 },
    ],
    extra: { quantity: 4, price: 500 },
  },
  catering: {
    quantity: 80,
    tiers: [
      { from: 1, price: 1200 },
      { from: 30, price: 1000 },
      { from: 60, price: 900 },
    ],
    extra: { quantity: 80, price: 100 },
  },
};

export const appliedTier = ({ quantity, tiers }: Example) =>
  tiers.findLast((tier) => tier.from <= quantity)!;

export const priceLine = (
  item: { name: string; unit: string },
  quantity: number,
  unit_price: number,
): PriceLine => ({
  ...item,
  item_id: item.name,
  quantity,
  unit_price,
  applied_min_qty: 1,
  total: quantity * unit_price,
});
