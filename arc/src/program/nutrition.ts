/** Nutrition content built from the athlete interview: no tracking, protein anchors, favorite foods kept. */

export const FAST_FOOD: { place: string; best: string[]; okay: string[]; skip: string[] }[] = [
  {
    place: "Chick-fil-A",
    best: ["12-count grilled nuggets + side of fruit (≈38 g protein)", "Grilled chicken sandwich + fruit cup", "Grilled Cool Wrap (no sauce or one sauce)"],
    okay: ["Regular chicken sandwich + small fries (planned)", "8-count nuggets + 12-count grilled nuggets"],
    skip: ["Large fries + milkshake as a snack", "Sweet tea (Diet Lemonade or water instead)"],
  },
  {
    place: "Chipotle",
    best: ["Bowl: double chicken, rice, black beans, cheese, salsa (≈60+ g protein)", "Steak bowl, half rice, beans, cheese, salsa"],
    okay: ["Burrito with single chicken, no sour cream", "Chips shared, not solo"],
    skip: ["Queso + chips + a burrito every time"],
  },
  {
    place: "McDonald's",
    best: ["2 × McDouble, no condiments (≈44 g protein)", "Egg McMuffin × 2 at breakfast (≈34 g)", "Quarter Pounder, no mayo, + apple slices"],
    okay: ["Big Mac without the sauce + small fries (planned)", "10-piece McNuggets + apple slices"],
    skip: ["Large fries + large soda as the meal", "McFlurry as an afternoon snack"],
  },
  {
    place: "Subway",
    best: ["Footlong double chicken or double steak, cheese, no mayo", "Protein bowl: double meat, cheese"],
    okay: ["6-inch + a protein shake"],
    skip: ["Footlong + chips + cookies"],
  },
  {
    place: "Sonic",
    best: ["Jr. Double Cheeseburger × 2, no mayo", "Grilled chicken sandwich"],
    okay: ["Single cheeseburger + small tots (planned)"],
    skip: ["Large slush / shake (100 g of sugar)", "Corn dogs + tots as a snack"],
  },
];

export const DEFAULT_MEALS: { name: string; when: string; protein: string; how: string }[] = [
  { name: "Egg + cheese breakfast tacos", when: "Breakfast", protein: "≈35 g", how: "4 eggs scrambled, shredded cheese, 2 tortillas. Add turkey sausage for +15 g." },
  { name: "Greek yogurt + fruit + granola", when: "Breakfast / snack", protein: "≈25 g", how: "1 cup Greek yogurt, grapes or apple, a handful of granola." },
  { name: "Burger night (at home)", when: "Dinner", protein: "≈45 g", how: "Two 4-oz 90/10 patties, cheese, bun. Mix finely grated onion or zucchini into the meat: you won't taste it." },
  { name: "Homemade pizza (planned weekly)", when: "Dinner", protein: "≈40 g", how: "Store-bought crust, extra mozzarella, chicken or turkey pepperoni. Blend spinach into the sauce: invisible." },
  { name: "Chili", when: "Meal prep", protein: "≈40 g", how: "Lean ground beef, beans, crushed tomatoes, chili seasoning. Blended carrots and peppers in the sauce. Makes 6 meals." },
  { name: "Chicken + rice bowls", when: "Meal prep", protein: "≈45 g", how: "Sheet-pan chicken thighs, rice, cheese, salsa. 4 lunches in 30 minutes." },
  { name: "Pasta with meat sauce", when: "Dinner", protein: "≈40 g", how: "Lean ground beef in jarred sauce (blend in carrots), pasta, parmesan." },
  { name: "Protein shake", when: "After training / grab-and-go", protein: "≈25–50 g", how: "1–2 scoops whey + milk + banana. The easiest anchor of the day." },
];

export const SNACK_SWAPS = [
  { from: "Goldfish all afternoon", to: "Beef sticks + an apple or orange" },
  { from: "Grazing until dinner", to: "One planned snack at ~2:30 pm: Greek yogurt or a shake" },
  { from: "Second Diet Coke after 1 pm", to: "Sparkling water (sleep at 9 pm matters)" },
];

export const GROCERY_DEFAULT: { name: string; category: string }[] = [
  { name: "Eggs (2 dozen)", category: "Protein" },
  { name: "Chicken thighs or breasts (family pack)", category: "Protein" },
  { name: "90/10 ground beef (2–3 lb)", category: "Protein" },
  { name: "Greek yogurt (large tubs)", category: "Protein" },
  { name: "Archer beef sticks", category: "Protein" },
  { name: "Whey protein", category: "Protein" },
  { name: "Shredded cheese / mozzarella", category: "Dairy" },
  { name: "Milk", category: "Dairy" },
  { name: "Apples", category: "Fruit" },
  { name: "Grapes", category: "Fruit" },
  { name: "Oranges / clementines", category: "Fruit" },
  { name: "Bananas", category: "Fruit" },
  { name: "Rice", category: "Carbs" },
  { name: "Tortillas", category: "Carbs" },
  { name: "Pasta", category: "Carbs" },
  { name: "Burger buns", category: "Carbs" },
  { name: "Pizza crusts", category: "Carbs" },
  { name: "Jarred pasta/pizza sauce", category: "Pantry" },
  { name: "Black beans / chili beans", category: "Pantry" },
  { name: "Crushed tomatoes", category: "Pantry" },
  { name: "Salsa", category: "Pantry" },
  { name: "Frozen spinach (for blending into sauce)", category: "Hidden veg" },
  { name: "Carrots (for blending into sauce)", category: "Hidden veg" },
  { name: "Creatine monohydrate", category: "Supplements" },
  { name: "Electrolyte packets (summer)", category: "Supplements" },
];

export const SCIENCE: { title: string; body: string }[] = [
  { title: "Why protein matters most", body: "Muscle is rebuilt from protein. While you're losing fat, high protein (about 0.9–1 g per pound of goal weight) is what makes the weight that comes off fat instead of muscle. It's also the most filling nutrient, which kills afternoon grazing." },
  { title: "Why a small deficit beats a crash diet", body: "A deficit of about 400–500 calories a day loses roughly 0.5–1 lb a week. Bigger deficits cost muscle, sleep, mood and training quality, and they're the ones people quit. Slow is the version that actually gets to visible abs." },
  { title: "Why the scale bounces", body: "Daily weight swings 2–4 lb from water, salt, carbs and sleep. That's why ARC shows a 7-day average: it's the trend, not the day, that tells the truth." },
  { title: "Why water first", body: "Even mild dehydration lowers performance and often shows up as 'hunger'. 100+ oz a day is the baseline in Dallas; more on training days and in summer." },
  { title: "Caffeine and sleep", body: "Caffeine's half-life is about 5–6 hours. A Diet Coke at 4 pm is still half in your system at 9:30 pm. Before 1 pm protects the sleep that recovery depends on." },
  { title: "Creatine", body: "Creatine monohydrate (5 g a day, any time) is the most studied supplement there is. It supports strength and muscle and may add 1–3 lb of water to the muscle at first. That's not fat." },
];
