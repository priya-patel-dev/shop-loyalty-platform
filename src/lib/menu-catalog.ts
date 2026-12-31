import type { MenuDietary } from '@/lib/types';

export interface MatchedFoodPreset {
  category: string;
  description: string;
  defaultPriceRupees: number;
  imageUrl: string;
  dietary: MenuDietary;
  badge: string | null;
}

export interface ParsedMenuDraft {
  name: string;
  category: string;
  description: string;
  priceRupees: number;
  imageUrl: string;
  dietary: MenuDietary;
  badge: string | null;
}

/**
 * Curated high-resolution Unsplash food photography with a cohesive
 * warm artisanal cafe tabletop aesthetic (rich warm lighting, wood/ceramic textures).
 */
const u = (photoId: string) =>
  `https://images.unsplash.com/photo-${photoId}?auto=format&fit=crop&w=900&q=82`;

export const CATEGORY_FALLBACK_IMAGES: Record<string, string> = {
  'Chai & Artisanal Teas': u('1561336313-0bd5e0b27ec8'),
  'Specialty Hot Coffees': u('1509042239860-f550ce710b93'),
  'Cold Brews & Shakes': u('1461023058943-07fcbe16d735'),
  'Artisanal Bakery': u('1555507036-ab1f4038808a'),
  'Savory Bites & Snacks': u('1601050690597-df0568f70950'),
  'Sandwiches & Burgers': u('1528735602780-2552fd46c7af'),
  'Pizzas & Pastas': u('1513104890138-7c749659a591'),
  'Desserts & Waffles': u('1606313564200-e75d5e30476c'),
  'Signature Specials': u('1495474472287-4d71bcdd2085'),
};

export const DEFAULT_FOOD_IMAGE = u('1495474472287-4d71bcdd2085');

interface FoodRule {
  keywords: string[];
  preset: MatchedFoodPreset;
}

const FOOD_RULES: FoodRule[] = [
  // --- CHAI & TEAS ---
  {
    keywords: ['masala chai', 'adrak chai', 'cutting chai', 'kulhad chai', 'kadak chai', 'elaichi chai', 'chai'],
    preset: {
      category: 'Chai & Artisanal Teas',
      description: 'Slow-simmered Assam tea infused with crushed ginger, green cardamom, and warm spices.',
      defaultPriceRupees: 45,
      imageUrl: u('1561336313-0bd5e0b27ec8'),
      dietary: 'veg',
      badge: 'Bestseller',
    },
  },
  {
    keywords: ['matcha', 'green tea'],
    preset: {
      category: 'Chai & Artisanal Teas',
      description: 'Ceremonial-grade stone-ground Japanese matcha whisked with silky steamed milk.',
      defaultPriceRupees: 190,
      imageUrl: u('1515823064-d6e0c04616a7'),
      dietary: 'veg',
      badge: "Barista's Pick",
    },
  },
  {
    keywords: ['iced tea', 'lemon tea', 'peach tea', 'hibiscus'],
    preset: {
      category: 'Cold Brews & Shakes',
      description: 'Chilled house-steeped black tea shaken over ice with zesty citrus and fresh mint.',
      defaultPriceRupees: 130,
      imageUrl: u('1556679343-c7306c1976bc'),
      dietary: 'veg',
      badge: 'Refreshing',
    },
  },
  {
    keywords: ['tea', 'earl grey', 'chamomile'],
    preset: {
      category: 'Chai & Artisanal Teas',
      description: 'Whole-leaf artisanal tea brewed fresh to order in a warm ceramic pot.',
      defaultPriceRupees: 95,
      imageUrl: u('1544787219-7f47ccb76574'),
      dietary: 'veg',
      badge: null,
    },
  },

  // --- COLD BREWS, FRAPPES, SHAKES & COOLERS ---
  {
    keywords: ['cold coffee', 'frappe', 'iced coffee', 'iced latte', 'cold brew', 'iced mocha'],
    preset: {
      category: 'Cold Brews & Shakes',
      description: 'Double-shot arabica espresso blended creamy over ice with velvety cocoa foam.',
      defaultPriceRupees: 165,
      imageUrl: u('1461023058943-07fcbe16d735'),
      dietary: 'veg',
      badge: 'Crowd Favorite',
    },
  },
  {
    keywords: ['oreo shake', 'chocolate shake', 'milkshake', 'kitkat shake', 'nutella shake', 'thick shake'],
    preset: {
      category: 'Cold Brews & Shakes',
      description: 'Rich Belgian chocolate gelato spun into an indulgent thick shake with whipped cream.',
      defaultPriceRupees: 195,
      imageUrl: u('1572490122747-3968b75cc699'),
      dietary: 'veg',
      badge: 'Indulgent',
    },
  },
  {
    keywords: ['strawberry shake', 'berry smoothie', 'mango smoothie', 'smoothie'],
    preset: {
      category: 'Cold Brews & Shakes',
      description: 'Sun-ripened fruit blended chilled with Greek yogurt and wildflower honey.',
      defaultPriceRupees: 185,
      imageUrl: u('1553530666-ba11a7da3888'),
      dietary: 'veg',
      badge: 'Fresh',
    },
  },
  {
    keywords: ['mojito', 'lime soda', 'lemonade', 'cooler', 'mocktail'],
    preset: {
      category: 'Cold Brews & Shakes',
      description: 'Muddled garden mint, crushed lime, and sparkling soda over cracked ice.',
      defaultPriceRupees: 145,
      imageUrl: u('1513558161293-cdaf765ed2fd'),
      dietary: 'veg',
      badge: 'Chilled',
    },
  },

  // --- HOT COFFEES ---
  {
    keywords: ['cappuccino', 'flat white'],
    preset: {
      category: 'Specialty Hot Coffees',
      description: 'Rich single-origin espresso crowned with velvety micro-foam and latte art.',
      defaultPriceRupees: 150,
      imageUrl: u('1509042239860-f550ce710b93'),
      dietary: 'veg',
      badge: 'Signature Roast',
    },
  },
  {
    keywords: ['latte', 'hazelnut', 'vanilla latte', 'caramel macchiato', 'macchiato'],
    preset: {
      category: 'Specialty Hot Coffees',
      description: 'Smooth double-shot espresso poured into silky steamed milk with roasted aroma.',
      defaultPriceRupees: 170,
      imageUrl: u('1570968915860-54d5c301fa9f'),
      dietary: 'veg',
      badge: null,
    },
  },
  {
    keywords: ['espresso', 'americano', 'black coffee', 'filter coffee', 'coffee'],
    preset: {
      category: 'Specialty Hot Coffees',
      description: 'Freshly ground medium-dark arabica pulled with rich golden crema.',
      defaultPriceRupees: 130,
      imageUrl: u('1514432324607-a09d9b4aefdd'),
      dietary: 'veg',
      badge: null,
    },
  },
  {
    keywords: ['hot chocolate', 'mocha', 'cocoa'],
    preset: {
      category: 'Specialty Hot Coffees',
      description: 'Melted dark couverture chocolate whisked into warm milk and toasted marshmallow.',
      defaultPriceRupees: 180,
      imageUrl: u('1542990253-0d0f5be5f0ed'),
      dietary: 'veg',
      badge: 'Cozy Classic',
    },
  },

  // --- ARTISANAL BAKERY ---
  {
    keywords: ['croissant', 'pain au chocolat', 'danish', 'puff'],
    preset: {
      category: 'Artisanal Bakery',
      description: 'Flaky 27-layer French-butter laminated pastry baked golden every morning.',
      defaultPriceRupees: 140,
      imageUrl: u('1555507036-ab1f4038808a'),
      dietary: 'veg',
      badge: 'Freshly Baked',
    },
  },
  {
    keywords: ['garlic bread', 'bruschetta'],
    preset: {
      category: 'Artisanal Bakery',
      description: 'Hearth-baked sourdough toasted with roasted garlic herb butter and melted mozzarella.',
      defaultPriceRupees: 155,
      imageUrl: u('1573140247632-f8fd74997d5c'),
      dietary: 'veg',
      badge: null,
    },
  },
  {
    keywords: ['muffin', 'cinnamon roll', 'banana bread', 'donut', 'doughnut', 'cookie'],
    preset: {
      category: 'Artisanal Bakery',
      description: 'Warm small-batch bakery treat dusted with brown sugar and Madagascar vanilla.',
      defaultPriceRupees: 125,
      imageUrl: u('1509440159596-0249088772ff'),
      dietary: 'egg',
      badge: null,
    },
  },

  // --- SAVORY BITES & INDIAN CAFE FAVORITES ---
  {
    keywords: ['samosa', 'kachori', 'pakora', 'cutlet'],
    preset: {
      category: 'Savory Bites & Snacks',
      description: 'Crisp golden pastry filled with spiced heirloom potatoes, roasted cumin, and mint chutney.',
      defaultPriceRupees: 55,
      imageUrl: u('1601050690597-df0568f70950'),
      dietary: 'veg',
      badge: 'Chai Pairing',
    },
  },
  {
    keywords: ['fries', 'french fries', 'peri peri fries', 'wedges'],
    preset: {
      category: 'Savory Bites & Snacks',
      description: 'Hand-cut crispy golden fries tossed in smoky house seasoning and sea salt.',
      defaultPriceRupees: 135,
      imageUrl: u('1573080496219-bb080dd4f877'),
      dietary: 'veg',
      badge: 'Crispy',
    },
  },
  {
    keywords: ['momo', 'momos', 'dimsum', 'dumpling'],
    preset: {
      category: 'Savory Bites & Snacks',
      description: 'Delicate hand-pleated dumplings served steaming hot with fiery roasted chili oil.',
      defaultPriceRupees: 150,
      imageUrl: u('1534422298391-e4f8c172dddb'),
      dietary: 'veg',
      badge: 'Street Classic',
    },
  },
  {
    keywords: ['nachos', 'tacos', 'quesadilla'],
    preset: {
      category: 'Savory Bites & Snacks',
      description: 'Crisp corn tortilla chips layered with warm cheddar queso, pico de gallo, and jalapenos.',
      defaultPriceRupees: 190,
      imageUrl: u('1513456852971-30c0b8199d4d'),
      dietary: 'veg',
      badge: 'Shareable',
    },
  },
  {
    keywords: ['dosa', 'idli', 'uttapam'],
    preset: {
      category: 'Savory Bites & Snacks',
      description: 'Crisp golden fermented rice crepe served with coconut chutney and aromatic sambar.',
      defaultPriceRupees: 140,
      imageUrl: u('1668236543090-82eba5ee5976'),
      dietary: 'veg',
      badge: null,
    },
  },

  // --- SANDWICHES, BURGERS & TOASTS ---
  {
    keywords: ['avocado toast', 'toast'],
    preset: {
      category: 'Sandwiches & Burgers',
      description: 'Smashed Hass avocado on toasted country sourdough with chili flakes and microgreens.',
      defaultPriceRupees: 210,
      imageUrl: u('1541519227354-08fa5d50c44d'),
      dietary: 'veg',
      badge: "Chef's Pick",
    },
  },
  {
    keywords: ['chicken sandwich', 'chicken club'],
    preset: {
      category: 'Sandwiches & Burgers',
      description: 'Char-grilled herb chicken layered in toasted artisan bread with garlic aioli.',
      defaultPriceRupees: 210,
      imageUrl: u('1528735602780-2552fd46c7af'),
      dietary: 'non_veg',
      badge: null,
    },
  },
  {
    keywords: ['paneer tikka sandwich', 'grilled sandwich', 'club sandwich', 'cheese sandwich', 'sandwich', 'panini', 'wrap', 'vada pav', 'pav bhaji'],
    preset: {
      category: 'Sandwiches & Burgers',
      description: 'Toasted multigrain panini stacked with smoky spiced filling, greens, and melted cheddar.',
      defaultPriceRupees: 175,
      imageUrl: u('1528735602780-2552fd46c7af'),
      dietary: 'veg',
      badge: 'Hearty',
    },
  },
  {
    keywords: ['chicken burger'],
    preset: {
      category: 'Sandwiches & Burgers',
      description: 'Crispy spiced chicken fillet on a toasted brioche bun with chipotle slaw.',
      defaultPriceRupees: 225,
      imageUrl: u('1568901346375-23c9450c58cd'),
      dietary: 'non_veg',
      badge: 'Bestseller',
    },
  },
  {
    keywords: ['burger', 'sliders'],
    preset: {
      category: 'Sandwiches & Burgers',
      description: 'Gourmet house patty glazed with aged cheddar, caramelized onions, and brioche bun.',
      defaultPriceRupees: 195,
      imageUrl: u('1568901346375-23c9450c58cd'),
      dietary: 'veg',
      badge: 'House Special',
    },
  },

  // --- PIZZAS, PASTAS & BOWLS ---
  {
    keywords: ['pizza', 'margherita', 'farmhouse', 'pepperoni'],
    preset: {
      category: 'Pizzas & Pastas',
      description: 'Wood-fired blistered crust topped with San Marzano tomato sauce, fresh basil, and fior di latte.',
      defaultPriceRupees: 285,
      imageUrl: u('1513104890138-7c749659a591'),
      dietary: 'veg',
      badge: 'Wood-Fired',
    },
  },
  {
    keywords: ['pasta', 'alfredo', 'arrabbiata', 'penne', 'spaghetti', 'mac and cheese', 'lasagna', 'maggi', 'noodles'],
    preset: {
      category: 'Pizzas & Pastas',
      description: 'Al-dente artisanal pasta tossed in slow-simmered herb sauce and aged parmesan.',
      defaultPriceRupees: 245,
      imageUrl: u('1621996346565-e3dbc646d9a9'),
      dietary: 'veg',
      badge: "Chef's Special",
    },
  },
  {
    keywords: ['salad', 'bowl', 'buddha bowl'],
    preset: {
      category: 'Savory Bites & Snacks',
      description: 'Crisp harvest greens, roasted seeds, cherry tomatoes, and citrus olive oil dressing.',
      defaultPriceRupees: 210,
      imageUrl: u('1512621776951-a57141f2eefd'),
      dietary: 'veg',
      badge: 'Wholesome',
    },
  },
  {
    keywords: ['biryani', 'rice'],
    preset: {
      category: 'Pizzas & Pastas',
      description: 'Fragrant long-grain basmati slow-cooked dum style with saffron and whole spices.',
      defaultPriceRupees: 260,
      imageUrl: u('1563379091339-03b21ab4a4f8'),
      dietary: 'veg',
      badge: 'Aromatic',
    },
  },

  // --- DESSERTS & WAFFLES ---
  {
    keywords: ['brownie', 'lava cake', 'chocolate cake', 'truffle'],
    preset: {
      category: 'Desserts & Waffles',
      description: 'Warm fudgy dark-chocolate walnut brownie served with rich molten ganache.',
      defaultPriceRupees: 175,
      imageUrl: u('1606313564200-e75d5e30476c'),
      dietary: 'veg',
      badge: 'Must Try',
    },
  },
  {
    keywords: ['cheesecake', 'biscoff', 'tiramisu', 'pastry', 'cake'],
    preset: {
      category: 'Desserts & Waffles',
      description: 'Velvety baked cream-cheese slice on a buttery biscuit crust with berry compote.',
      defaultPriceRupees: 215,
      imageUrl: u('1533134242443-d4fd215305ad'),
      dietary: 'veg',
      badge: "Chef's Pick",
    },
  },
  {
    keywords: ['waffle', 'pancake', 'pancakes', 'crepe'],
    preset: {
      category: 'Desserts & Waffles',
      description: 'Crisp golden Belgian waffle drizzled with warm maple syrup and fresh berries.',
      defaultPriceRupees: 185,
      imageUrl: u('1562376552-0d160a2f238d'),
      dietary: 'veg',
      badge: 'Golden Crisp',
    },
  },
  {
    keywords: ['ice cream', 'gelato', 'sundae', 'affogato', 'sweet', 'mithai', 'gulab jamun'],
    preset: {
      category: 'Desserts & Waffles',
      description: 'Artisanal small-batch creamery scoop topped with roasted nuts and caramel.',
      defaultPriceRupees: 145,
      imageUrl: u('1563805042-7684c019e1cb'),
      dietary: 'veg',
      badge: null,
    },
  },
];

export const CURATED_PHOTO_GALLERY: Array<{ label: string; url: string }> = [
  { label: 'Masala Chai', url: u('1561336313-0bd5e0b27ec8') },
  { label: 'Latte Art Cappuccino', url: u('1509042239860-f550ce710b93') },
  { label: 'Iced Cold Coffee', url: u('1461023058943-07fcbe16d735') },
  { label: 'Matcha Latte', url: u('1515823064-d6e0c04616a7') },
  { label: 'Butter Croissant', url: u('1555507036-ab1f4038808a') },
  { label: 'Golden Samosas', url: u('1601050690597-df0568f70950') },
  { label: 'Artisan Sandwich', url: u('1528735602780-2552fd46c7af') },
  { label: 'Gourmet Burger', url: u('1568901346375-23c9450c58cd') },
  { label: 'Wood-Fired Pizza', url: u('1513104890138-7c749659a591') },
  { label: 'Herb Pasta', url: u('1621996346565-e3dbc646d9a9') },
  { label: 'Fudge Brownie', url: u('1606313564200-e75d5e30476c') },
  { label: 'Baked Cheesecake', url: u('1533134242443-d4fd215305ad') },
  { label: 'Belgian Waffle', url: u('1562376552-0d160a2f238d') },
  { label: 'Chocolate Shake', url: u('1572490122747-3968b75cc699') },
];

/**
 * Matches any dish/drink name entered by a cafe owner to a real aesthetic food photo,
 * category, dietary tag, and cafe tasting note.
 */
export function matchFoodAesthetic(rawName: string): MatchedFoodPreset {
  const lower = rawName.trim().toLowerCase();
  const isChickenOrMeat = /\b(chicken|mutton|lamb|fish|prawn|meat|pepperoni|bacon)\b/.test(lower);
  const isEgg = !isChickenOrMeat && /\b(egg|omelette)\b/.test(lower);

  for (const rule of FOOD_RULES) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      return {
        ...rule.preset,
        dietary: isChickenOrMeat ? 'non_veg' : isEgg ? 'egg' : rule.preset.dietary,
      };
    }
  }

  return {
    category: 'Signature Specials',
    description: `House-crafted ${rawName.trim()} prepared fresh to order with signature cafe ingredients.`,
    defaultPriceRupees: 160,
    imageUrl: DEFAULT_FOOD_IMAGE,
    dietary: isChickenOrMeat ? 'non_veg' : isEgg ? 'egg' : 'veg',
    badge: "Chef's Special",
  };
}

function toTitleCase(str: string): string {
  return str
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((w) => (w.length > 2 ? w[0].toUpperCase() + w.slice(1) : w.toLowerCase() === 'of' ? 'of' : w[0]?.toUpperCase() + w.slice(1)))
    .join(' ');
}

/**
 * Parses a quick multi-item list entered by a cafe owner.
 * Supports lines or comma-separated entries with optional prices, e.g.:
 *   "Masala Chai 45, Cold Coffee ₹160, Paneer Tikka Sandwich - 180, Chocolate Brownie"
 */
export function parseQuickMenuInput(rawInput: string): ParsedMenuDraft[] {
  const tokens = rawInput
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  const drafts: ParsedMenuDraft[] = [];
  const seen = new Set<string>();

  for (const token of tokens) {
    // Extract optional trailing or embedded price like "Masala Chai ₹45", "Cold Coffee - 150", "Samosa (50)"
    if (token.length > 120) continue;
    let cleanName = token;
    let parsedPrice: number | null = null;

    const priceMatch = token.match(
      /^(.*?)(?:\s*[-–:|@]\s*|\s+)(?:₹|rs\.?\s*|inr\s*)?(\d{2,5})(?:\s*\/-)?\s*$/i
    );
    if (priceMatch && priceMatch[1].trim().length >= 2) {
      cleanName = priceMatch[1].trim();
      parsedPrice = Number(priceMatch[2]);
    } else {
      const parenMatch = token.match(/^(.*?)\(\s*(?:₹|rs\.?\s*)?(\d{2,5})\s*\)\s*$/i);
      if (parenMatch && parenMatch[1].trim().length >= 2) {
        cleanName = parenMatch[1].trim();
        parsedPrice = Number(parenMatch[2]);
      }
    }

    cleanName = cleanName.replace(/^[\d.)\-•*]+\s*/, '').trim();
    if (cleanName.length < 2) continue;

    const key = cleanName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const preset = matchFoodAesthetic(cleanName);
    drafts.push({
      name: toTitleCase(cleanName),
      category: preset.category,
      description: preset.description,
      priceRupees: parsedPrice && parsedPrice >= 1 ? parsedPrice : preset.defaultPriceRupees,
      imageUrl: preset.imageUrl,
      dietary: preset.dietary,
      badge: preset.badge,
    });
  }

  return drafts;
}
