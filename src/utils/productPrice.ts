import { Product } from "../types";

export type ProductPriceEntry = {
  price?: number;
  date?: Date | string;
};

export const getLatestPriceEntry = (
  product?: Pick<Product, "prices"> | null,
): ProductPriceEntry | undefined => {
  let latestEntry: ProductPriceEntry | undefined;
  let latestTime = -Infinity;

  for (const entry of product?.prices || []) {
    if (typeof entry.price !== "number" || !Number.isFinite(entry.price)) continue;
    if (!entry.date) continue;

    const time = new Date(entry.date).getTime();
    if (!Number.isFinite(time)) continue;

    if (!latestEntry || time > latestTime) {
      latestEntry = entry;
      latestTime = time;
    }
  }

  if (latestEntry) return latestEntry;

  return (product?.prices || []).find(
    (entry) => typeof entry.price === "number" && Number.isFinite(entry.price),
  );
};

export const getLatestProductPrice = (
  product?: Pick<Product, "prices" | "originalPrice"> | null,
): number => {
  return getLatestPriceEntry(product)?.price ?? product?.originalPrice ?? 0;
};
