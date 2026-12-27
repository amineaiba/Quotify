import { api } from "./api";

export type CatalogItemTier = {
  id: string;
  min_qty: number;
  unit_price: number;
};

export type CatalogItem = {
  id: string;
  name: string;
  unit: string;
  tiers: CatalogItemTier[];
};

export type CatalogItemInput = {
  name: string;
  unit: string;
  tiers: { min_qty: number; unit_price: number }[];
};

export type ImportItem = CatalogItemInput;

export type ImportPreview = {
  new: ImportItem[];
  changed: (ImportItem & { before: ImportItem })[];
  unchanged: number;
  errors: { line: number; code: string }[];
};

export const CATALOG_KEY = ["catalog-items"];

export const catalogApi = {
  list: () => api.get<CatalogItem[]>("/api/v1/catalog/items"),
  create: (item: CatalogItemInput) => api.post<CatalogItem>("/api/v1/catalog/items", item),
  update: (id: string, item: CatalogItemInput) =>
    api.put<CatalogItem>(`/api/v1/catalog/items/${id}`, item),
  remove: (id: string) => api.delete<void>(`/api/v1/catalog/items/${id}`),
  export: () => api.getFile("/api/v1/catalog/export"),
  previewImport: (file: File) => api.postFile<ImportPreview>("/api/v1/catalog/import/preview", file),
  import: (file: File) =>
    api.postFile<{ added: number; changed: number }>("/api/v1/catalog/import", file),
};
