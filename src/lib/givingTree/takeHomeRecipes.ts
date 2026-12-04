// ─── Take-home cocktail recipes for the Giving Tree pop-up ───────────────────
//
// Copied from the CG Bible (Christmas Menu testament) on 2026-12-04.
// Cocktails are written for one drink. Every house-made component (syrups,
// infusions, mulled wine) is rescaled from its Bible yield to make about
// half a quart (16 oz), since nobody makes ¾ oz of syrup at home.
//
// To change wording, edit here. Cocktail art comes from the pop-up's own
// cocktail list in the admin when a cocktail there has the same name.

export type PrepKind = "syrup" | "infusion" | "wine";

export interface Prep {
  id: string;
  name: string;
  kind: PrepKind;
  /** What the batch makes, e.g. "About ½ quart (16 oz)". */
  makes: string;
  ingredients: string[];
  steps: string[];
}

export interface TakeHomeCocktail {
  id: string;
  name: string;
  /** Short flavor line from the Bible. */
  flavor: string;
  /** One-drink build. `prep` links a line to a make-ahead recipe. */
  ingredients: { amount: string; item: string; prep?: string }[];
  steps: string[];
  glass: string;
}

const HALF_QUART = "About ½ quart (16 oz)";
const SOUS_VIDE_AT_HOME =
  "No sous vide? Seal everything in a zip-top bag or jar and hold it in a pot of water kept at 165°F, checking with a thermometer.";
const SOUS_VIDE_AT_HOME_ALCOHOL =
  "No sous vide? Seal everything tightly in a zip-top bag or jar and hold it in a pot of water on the lowest heat you can, no hotter than 165°F, checking with a thermometer. Be very careful: warm alcohol gives off flammable vapor, so keep it sealed, keep it away from open flame and never let it boil.";

export const STORAGE: Record<PrepKind, string> = {
  syrup: "Keep it in a sealed jar in your fridge. It stays good for up to a month.",
  infusion: "Keep it in a sealed bottle in your fridge. It's best within a month.",
  wine: "Keep it in a sealed jar in your fridge and use it within a week.",
};

export const PREPS: Record<string, Prep> = {
  "black-plum-tequila": {
    id: "black-plum-tequila",
    name: "Black Plum Tequila",
    kind: "infusion",
    makes: HALF_QUART,
    ingredients: ["18 oz (about 530 ml) Tromba Blanco Tequila", "2 black plums, roughly chopped"],
    steps: [
      "Combine the tequila and chopped plums in a sous vide bag.",
      "Sous vide at 165°F for 3 hours.",
      "Strain out the plums and let it cool before bottling.",
      SOUS_VIDE_AT_HOME_ALCOHOL,
    ],
  },
  "morita-honey-syrup": {
    id: "morita-honey-syrup",
    name: "Morita Honey Syrup",
    kind: "syrup",
    makes: HALF_QUART,
    ingredients: ["1⅓ cups honey", "1⅓ cups water", "33 g dried morita chiles"],
    steps: ["Add everything to a pot and bring it to a boil.", "Lower the heat and simmer for a few minutes.", "Strain out the chiles and let it cool."],
  },
  "chestnut-licor-43-tromba": {
    id: "chestnut-licor-43-tromba",
    name: "Roasted Chestnut Licor 43 & Tromba",
    kind: "infusion",
    makes: HALF_QUART,
    ingredients: ["1⅓ cups (about 10½ oz) Licor 43", "1 cup (8 oz) Tromba Blanco Tequila", "4¼ oz (about 120 g) roasted chestnuts, shelled"],
    steps: [
      "Use pre-roasted, shelled chestnuts, or roast your own at 350°F until they pop, then shell them.",
      "Combine the chestnuts, Licor 43 and tequila in a sous vide bag.",
      "Sous vide at 165°F for at least 2 hours, then strain and let it cool.",
      SOUS_VIDE_AT_HOME_ALCOHOL,
    ],
  },
  "charred-cinnamon-caramel": {
    id: "charred-cinnamon-caramel",
    name: "Charred Cinnamon Caramel",
    kind: "syrup",
    makes: HALF_QUART,
    ingredients: ["1⅓ cups white sugar", "4 tsp water, for the caramel", "1⅓ cups water, to finish", "4 cinnamon sticks"],
    steps: [
      "Stir the sugar and 4 tsp of water together in a pot over medium heat, stirring now and then as it caramelizes.",
      "Meanwhile, char the cinnamon sticks with a kitchen torch on a metal sheet pan: one side, then flip and char the other.",
      "When the sugar turns dark brown (not black), very carefully pour in the 1⅓ cups of water and step back. It will steam and splatter.",
      "Once it calms down, stir, add the charred cinnamon and simmer for a full 15 minutes.",
      "Strain and let it cool.",
    ],
  },
  "rosemary-simple": {
    id: "rosemary-simple",
    name: "Rosemary Simple Syrup",
    kind: "syrup",
    makes: HALF_QUART,
    ingredients: ["1⅓ cups white sugar", "1⅓ cups water", "2 big sprigs rosemary, chopped"],
    steps: ["Stir the rosemary, sugar and water together in a pot.", "Bring to a boil, then simmer for 5 minutes.", "Strain and let it cool."],
  },
  "spiced-oleo-saccharum": {
    id: "spiced-oleo-saccharum",
    name: "Spiced Oleo Saccharum",
    kind: "syrup",
    makes: HALF_QUART,
    ingredients: [
      "1⅔ cups white sugar",
      "1⅔ cups water",
      "Peels of 2½ lemons",
      "2 or 3 whole cloves",
      "2 cinnamon sticks",
      "1 star anise pod",
      "4 allspice berries",
    ],
    steps: ["Combine everything in a sous vide bag.", "Sous vide at 165°F for 2 hours.", "Strain and let it cool.", SOUS_VIDE_AT_HOME],
  },
  "mulled-wine": {
    id: "mulled-wine",
    name: "Mulled Wine",
    kind: "wine",
    makes: HALF_QUART,
    ingredients: [
      "2 cups (16 oz) dry red wine",
      "½ orange, cut into quarters",
      "2½ Tbsp white sugar",
      "1¼ oz bourbon",
      "1 cinnamon stick",
      "4 whole cloves",
      "1 star anise pod",
      "4 green cardamom pods",
    ],
    steps: ["Combine everything in a sous vide bag.", "Sous vide at 165°F for 1 hour.", "Strain and let it cool.", SOUS_VIDE_AT_HOME_ALCOHOL],
  },
};

export const TAKE_HOME_COCKTAILS: TakeHomeCocktail[] = [
  {
    id: "dancing-visions",
    name: "Dancing Visions",
    flavor: "Slight Spice, Slight Fruit, Much Love",
    ingredients: [
      { amount: "2 oz", item: "Black Plum Tequila", prep: "black-plum-tequila" },
      { amount: "¾ oz", item: "Morita Honey Syrup", prep: "morita-honey-syrup" },
      { amount: "¾ oz", item: "fresh lime juice" },
    ],
    steps: [
      "Rim an old fashioned glass with Mui salt (sour plum powder and salt) and fill it with ice.",
      "Shake the tequila, syrup and lime juice hard with ice.",
      "Strain into the glass and garnish with mint.",
    ],
    glass: "Mui-salt rimmed old fashioned glass, rocks, mint",
  },
  {
    id: "belsnickels-tini-tickles",
    name: "Belsnickel’s Tini Tickles",
    flavor: "Roasted chestnut, cold brew and peppermint stout",
    ingredients: [
      { amount: "2½ oz", item: "Roasted Chestnut Licor 43 & Tromba", prep: "chestnut-licor-43-tromba" },
      { amount: "1½ oz", item: "Metric cold brew concentrate" },
      { amount: "¼ oz", item: "Charred Cinnamon Caramel", prep: "charred-cinnamon-caramel" },
      { amount: "2 oz", item: "Pipeworks Rudolph vs Unicorn Peppermint Milk Stout" },
    ],
    steps: [
      "Pour the stout into an old fashioned glass first.",
      "Shake the chestnut infusion, cold brew and caramel hard with ice.",
      "Strain on top of the stout.",
      "Serve the glass on a plate with chocolate drizzle and black M&M's around it.",
    ],
    glass: "Old fashioned glass on a plate with chocolate drizzle and black M&M's",
  },
  {
    id: "yonder-sour",
    name: "Yonder Sour",
    flavor: "Tequila, mezcal, rosemary and lemon",
    ingredients: [
      { amount: "1 oz", item: "Tromba Blanco Tequila" },
      { amount: "½ oz", item: "Mal Bien Mezcal" },
      { amount: "2 tsp (about ⅓ oz)", item: "Angostura bitters" },
      { amount: "¾ oz", item: "fresh lemon juice" },
      { amount: "¾ oz", item: "Rosemary Simple Syrup", prep: "rosemary-simple" },
    ],
    steps: ["Shake everything hard with ice.", "Strain into an old fashioned glass."],
    glass: "Old fashioned glass",
  },
  {
    id: "gluh-york",
    name: "Glüh York, Glüh York",
    flavor: "Bourbon, spiced oleo, lemon and mulled wine",
    ingredients: [
      { amount: "1½ oz", item: "bourbon" },
      { amount: "¾ oz", item: "Spiced Oleo Saccharum", prep: "spiced-oleo-saccharum" },
      { amount: "¾ oz", item: "fresh lemon juice" },
      { amount: "½ oz", item: "Mulled Wine", prep: "mulled-wine" },
    ],
    steps: [
      "Shake the bourbon, oleo saccharum and lemon juice hard with ice.",
      "Strain into a chilled coupe.",
      "Slowly pour the mulled wine over the back of a spoon so it floats on top.",
      "Float a whole star anise pod in the center.",
    ],
    glass: "Coupe, mulled wine float, star anise",
  },
];
