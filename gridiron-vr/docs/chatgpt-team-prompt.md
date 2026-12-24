# Prompt for ChatGPT: the 24 teams

Copy everything inside the box below into ChatGPT, then send back what it gives you. The answer is
one block of JSON that the game can load as-is (teams, uniforms, helmets, logos, mascots,
stadiums, crowd noise, sideline trash talk).

```text
You are the art director and league designer for an original VR football video game in the style of a classic college football console game. Design 24 completely fictional football teams and return them as ONE valid JSON code block (no comments, no trailing commas, nothing outside the code block).

THE 24 TEAMS
- 6 high school teams (level "hs"): small towns, Friday-night-lights feel, 1,500 to 9,000 seats.
- 6 college teams (level "college"): big campus atmosphere, marching bands, traditions, 30,000 to 105,000 seats. The FIRST college team already exists and must be kept exactly: the Bayou Cougars, id "COU", colours maroon #74222C, gold #DCA028 and white #FBFBFB, a white mesh jersey with maroon and gold trim and maroon numbers outlined in gold, light grey pants (#DEDEDE) with maroon and gold stripes, a gold helmet (#E5A000) with a maroon facemask (#6E1E28), chest wordmark "COUGARS". Fill in everything else for them (mascot, stadium, traditions...) and create 5 more college teams.
- 12 pro teams (level "pro"): one league, two divisions of 6, modern stadiums of 60,000 to 82,000 seats.

NAMING RULES (very important)
- Every name must be original. Never use, or closely imitate, the name, nickname, logo, colours-plus-city combination, mascot or tradition of any real professional, college or high school team, past or present, and no real league, conference, person, sponsor or brand.
- Cities: believable American towns, cities or regions (real or invented), as long as the city + nickname pair does not belong to a real team.
- Keep everything family friendly.

UNIFORM TEMPLATE (the game uses one detailed 3D player, so stay inside these parts)
- Jersey: one base colour, with trim colour 1 and trim colour 2 on the collar and the sleeve bands, numbers in a fill colour with an outline colour, and an optional chest wordmark above the number (team name or school name, at most 10 letters, or null).
- Pants: one colour, with a side stripe in two colours (or none).
- Socks: one colour. Gloves and cleats: one colour each.
- Helmet: a shell colour, a finish (gloss, matte, satin or chrome), a facemask colour, a centre stripe (none, single, double or triple) in given colours, and a logo on both sides.
- Visor tint (optional): clear, smoke, or one colour.
- Give every team a home, an away and an alternate uniform. Away is usually white or light.
- Apparel maker: every team wears one of the game's three FICTIONAL apparel makers (these replace real brands, never mention real ones):
  "APEXA": sleek, minimal speed-cut uniforms with clean lines (mark: a chevron).
  "VOLTRIX": bold, aggressive, angular panels and contrast side panels (mark: a lightning bolt).
  "TALONIX": classic shoulder stripes and heritage looks (mark: three slanted stripes).
  Spread them evenly across the 24 teams and let the maker's style show in the uniform design.

LOGO RULE
Logos must be simple enough to draw from your description with basic shapes and text: a monogram of 1 to 3 letters, optionally inside a shape (circle, shield, diamond, oval, star, triangle or none), with fill and outline colours, plus an optional simple icon (for example "paw print", "lightning bolt", "anchor", "pine tree", "flame"). Describe the full mascot logo separately for later art.

COLOURS
All colours are 6-digit hex like "#1A2B3C". Every team needs a clearly different colour scheme from the others, and numbers must contrast strongly with their jersey.

JSON SHAPE (follow exactly; use these keys and value types)
{
  "league": { "pro_name": string, "pro_divisions": [string, string], "college_conference": string, "hs_district": string },
  "teams": [
    {
      "id": "3 capital letters, unique",
      "level": "hs" | "college" | "pro",
      "division": string or null,
      "city": string,
      "name": string,
      "school": string or null,
      "short": "scoreboard name, max 10 letters",
      "colors": { "primary": hex, "secondary": hex, "tertiary": hex },
      "apparel": "APEXA" | "VOLTRIX" | "TALONIX",
      "uniforms": {
        "home": UNIFORM, "away": UNIFORM, "alternate": UNIFORM
      },
      "helmet": {
        "shell": hex, "finish": "gloss" | "matte" | "satin" | "chrome", "facemask": hex,
        "stripe": { "style": "none" | "single" | "double" | "triple", "colors": [hex] },
        "logo": { "letters": string, "shape": "circle" | "shield" | "diamond" | "oval" | "star" | "triangle" | "none", "fill": hex, "outline": hex, "icon": string or null }
      },
      "visor": "clear" | "smoke" | hex,
      "mascot": { "name": string, "animal_or_character": string, "look": "one or two sentences", "logo_description": "one sentence for an artist" },
      "stadium": {
        "name": string,
        "capacity": number,
        "type": "small-town bleachers" | "horseshoe" | "open bowl" | "covered bowl" | "dome" | "retractable roof",
        "surface": "grass" | "turf",
        "turf_color": hex,
        "end_zone": { "color": hex, "text": string, "text_color": hex },
        "midfield": "description of the midfield logo",
        "seat_colors": [hex, hex],
        "lights": "day" | "night" | "Friday night lights",
        "climate": "warm" | "mild" | "cold" | "snowy" | "rainy" | "humid",
        "crowd_noise": 1-10,
        "impulse": 1-5,
        "impulse_note": "what makes it loud and how it rattles visiting teams (a few false starts, hard to hear the play call), never unfair",
        "traditions": [three short original traditions],
        "chants": [three short original crowd chants, two to five words],
        "band": "marching band style in one sentence"
      },
      "rival": "id of another team",
      "ratings": { "offense": 60-99, "defense": 60-99 },
      "trash_talk": [eight short funny lines the team's sideline yells at an opponent who walks over to taunt them: playful, clean, about football, one to eight words each]
    }
  ]
}

UNIFORM = {
  "jersey": hex, "trim1": hex, "trim2": hex,
  "number_fill": hex, "number_outline": hex,
  "wordmark": string or null,
  "sleeve_style": "short" | "cut",
  "pants": hex, "pants_stripe": [hex, hex] or [],
  "socks": hex, "gloves": hex, "cleats": hex,
  "notes": "one sentence on the look"
}

Before answering, check that: there are exactly 24 teams (6 hs, 6 college with the Cougars first, 12 pro split 6 and 6), every id is unique, every rival exists, every hex is valid, and nothing matches a real team or brand. Then output only the JSON code block.
```
