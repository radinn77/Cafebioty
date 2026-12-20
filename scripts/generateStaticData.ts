import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SEED_INGREDIENTS, SEED_PRODUCTS } from '../src/data/catalogSeedData.ts';
import {
  DEFAULT_STOREFRONT_FILTER_CONFIG,
  DEFAULT_STOREFRONT_HIGHLIGHTS,
} from '../src/lib/storefrontDefaults.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const outDir = path.resolve(__dirname, '..', 'public', 'static-data');

fs.mkdirSync(outDir, { recursive: true });

const staticProducts = SEED_PRODUCTS.map((item, idx) => ({
  id: idx + 1,
  ...item,
  discountPercent: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
}));

const staticIngredients = SEED_INGREDIENTS.map((item, idx) => ({
  id: idx + 1,
  ...item,
}));

const staticStorefrontConfig = {
  highlights: DEFAULT_STOREFRONT_HIGHLIGHTS,
  filterConfig: DEFAULT_STOREFRONT_FILTER_CONFIG,
};

fs.writeFileSync(
  path.join(outDir, 'products.json'),
  JSON.stringify(staticProducts),
  'utf8'
);
fs.writeFileSync(
  path.join(outDir, 'science.json'),
  JSON.stringify(staticIngredients),
  'utf8'
);
fs.writeFileSync(
  path.join(outDir, 'storefront-config.json'),
  JSON.stringify(staticStorefrontConfig),
  'utf8'
);

console.log(
  `Generated static fallback data: ${staticProducts.length} products, ${staticIngredients.length} ingredients.`
);
