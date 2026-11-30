import type { Exercise } from "./types";

/**
 * Built-in exercise library. Demo videos: an entry only gets a `url` once the link has been
 * checked against an official or licensed source. Until then the app shows the cues and the
 * named source to look for.
 */
const HYROX = { source: "HYROX official station standards (hyrox.com)" };
const C2 = (m: string) => ({ source: `Concept2 official ${m} technique video (concept2.com)` });
const NONE = { source: "Demo not added yet" };

export const EXERCISES: Exercise[] = [
  // ---------- Upper: push ----------
  {
    id: "bench-press", name: "Bench Press", category: "upper", muscles: ["Chest", "Front delts", "Triceps"],
    equipment: ["Barbell", "Bench", "Rack"], difficulty: "intermediate", tracking: "weight_reps",
    cues: ["Eyes under the bar", "Shoulder blades squeezed together and down", "Feet planted, slight arch", "Lower to the lower chest, elbows 45–60°", "Bar in the heel of the palm, wrists stacked"],
    mistakes: ["Elbows flared to 90°", "Bouncing off the chest", "Butt lifting off the bench", "Wrists bent back"],
    alternatives: ["db-bench-press", "machine-chest-press", "push-up"], demo: NONE,
  },
  {
    id: "db-bench-press", name: "Dumbbell Bench Press", category: "upper", muscles: ["Chest", "Front delts", "Triceps"],
    equipment: ["Dumbbells", "Bench"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Neutral or slightly turned-in grip", "Shoulder blades pinned", "Lower until a deep chest stretch", "Press up and slightly in"],
    mistakes: ["Dumbbells drifting too wide", "Short range at the bottom"],
    alternatives: ["bench-press", "machine-chest-press", "push-up"], demo: NONE,
    forLimit: { wrist: "Neutral grip is the go-to if your wrist ever complains on barbell bench." },
  },
  {
    id: "incline-db-press", name: "Incline Dumbbell Press", category: "upper", muscles: ["Upper chest", "Front delts", "Triceps"],
    equipment: ["Dumbbells", "Incline bench"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Bench at 30°", "Elbows slightly tucked", "Stretch at the bottom, squeeze at the top"],
    mistakes: ["Bench too steep (turns into a shoulder press)", "Arching off the bench"],
    alternatives: ["db-bench-press", "machine-chest-press"], demo: NONE,
  },
  {
    id: "machine-chest-press", name: "Machine Chest Press", category: "upper", muscles: ["Chest", "Triceps"],
    equipment: ["Machine"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Handles at mid-chest", "Shoulders down and back", "Full stretch, controlled press"],
    mistakes: ["Shoulders rolling forward at lockout"], alternatives: ["db-bench-press", "push-up"], demo: NONE,
  },
  {
    id: "cable-fly", name: "Cable Fly", category: "upper", muscles: ["Chest"],
    equipment: ["Cable"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Slight bend in the elbows, fixed", "Hug a big tree", "Squeeze 1 s where the hands meet"],
    mistakes: ["Turning it into a press", "Going too heavy and losing the stretch"],
    alternatives: ["pec-deck", "db-bench-press"], demo: NONE,
  },
  {
    id: "pec-deck", name: "Pec Deck", category: "upper", muscles: ["Chest"],
    equipment: ["Machine"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Elbows soft", "Control the stretch", "Squeeze at the middle"], mistakes: ["Bouncing out of the stretch"],
    alternatives: ["cable-fly"], demo: NONE,
  },
  {
    id: "push-up", name: "Push-up", category: "upper", muscles: ["Chest", "Triceps", "Front delts", "Core"],
    equipment: ["Bodyweight"], difficulty: "beginner", tracking: "reps",
    cues: ["Hands just outside the shoulders", "Straight line head to heels, glutes tight", "Chest to a fist-height target", "Full lockout"],
    mistakes: ["Sagging hips", "Head reaching forward", "Half reps"],
    alternatives: ["db-bench-press", "machine-chest-press"], demo: NONE,
  },
  {
    id: "db-shoulder-press", name: "Dumbbell Shoulder Press", category: "upper", muscles: ["Shoulders", "Triceps"],
    equipment: ["Dumbbells", "Bench"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Seated, back supported", "Dumbbells start at ear height", "Press up and slightly in", "Ribs down"],
    mistakes: ["Arching the lower back", "Half reps"], alternatives: ["landmine-press", "machine-shoulder-press"], demo: NONE,
  },
  {
    id: "landmine-press", name: "Landmine Press", category: "upper", muscles: ["Shoulders", "Upper chest", "Triceps"],
    equipment: ["Barbell", "Landmine"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Half-kneeling or standing", "Press up and forward along the arc", "Squeeze the glute on the down-knee side"],
    mistakes: ["Leaning back to finish the rep"], alternatives: ["db-shoulder-press"], demo: NONE,
    forLimit: { wrist: "Wrist-friendly (neutral grip) pressing option." },
  },
  {
    id: "machine-shoulder-press", name: "Machine Shoulder Press", category: "upper", muscles: ["Shoulders", "Triceps"],
    equipment: ["Machine"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Handles at ear height", "Press to just short of lockout", "Control down"], mistakes: ["Arching off the pad"],
    alternatives: ["db-shoulder-press"], demo: NONE,
  },
  {
    id: "lateral-raise", name: "Lateral Raise", category: "upper", muscles: ["Side delts"],
    equipment: ["Dumbbells"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Slight lean forward", "Lead with the elbows", "Raise to shoulder height", "2 s down"],
    mistakes: ["Swinging the weight", "Shrugging up to the ears"], alternatives: ["cable-lateral-raise"], demo: NONE,
  },
  {
    id: "cable-lateral-raise", name: "Cable Lateral Raise", category: "upper", muscles: ["Side delts"],
    equipment: ["Cable"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Cable behind the body", "Arm out to the side to shoulder height", "Constant tension"], mistakes: ["Turning it into a front raise"],
    alternatives: ["lateral-raise"], demo: NONE,
  },
  {
    id: "face-pull", name: "Face Pull", category: "upper", muscles: ["Rear delts", "Upper back", "Rotator cuff"],
    equipment: ["Cable", "Rope"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Rope at face height", "Pull to the forehead, hands apart", "Finish with thumbs pointing back"],
    mistakes: ["Too heavy, turning it into a row"], alternatives: ["rear-delt-fly"], demo: NONE,
  },
  {
    id: "rear-delt-fly", name: "Rear Delt Fly", category: "upper", muscles: ["Rear delts", "Upper back"],
    equipment: ["Dumbbells"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Chest on an incline bench", "Arms wide, slight elbow bend", "Squeeze, don't swing"], mistakes: ["Using momentum"],
    alternatives: ["face-pull"], demo: NONE,
  },
  {
    id: "dip", name: "Dip", category: "upper", muscles: ["Triceps", "Chest"],
    equipment: ["Dip bars"], difficulty: "intermediate", tracking: "reps",
    cues: ["Slight forward lean", "Lower until shoulders are just below elbows", "Lock out at the top"],
    mistakes: ["Dropping too deep", "Shrugging"], alternatives: ["triceps-pushdown"], demo: NONE,
    forLimit: { wrist: "Dips load the wrist in extension. Skip them if your wrist complains." },
  },
  // ---------- Upper: pull ----------
  {
    id: "pull-up", name: "Pull-up", category: "upper", muscles: ["Lats", "Upper back", "Biceps", "Grip"],
    equipment: ["Pull-up bar"], difficulty: "intermediate", tracking: "reps",
    cues: ["Dead hang start", "Shoulder blades down first", "Elbows to the ribs", "Chin over the bar", "Control all the way down"],
    mistakes: ["Half reps", "Kipping", "Shrugging"], alternatives: ["lat-pulldown", "chin-up"], demo: NONE,
  },
  {
    id: "weighted-pull-up", name: "Weighted Pull-up", category: "upper", muscles: ["Lats", "Upper back", "Biceps"],
    equipment: ["Pull-up bar", "Dip belt or dumbbell"], difficulty: "advanced", tracking: "weight_reps",
    cues: ["Same as pull-up", "Weight hangs still, no swing", "Log the added weight only"], mistakes: ["Losing full range as weight goes up"],
    alternatives: ["pull-up", "lat-pulldown"], demo: NONE,
  },
  {
    id: "chin-up", name: "Chin-up", category: "upper", muscles: ["Lats", "Biceps"],
    equipment: ["Pull-up bar"], difficulty: "intermediate", tracking: "reps",
    cues: ["Palms facing you, shoulder width", "Chest to the bar", "Slow negatives"], mistakes: ["Half reps"],
    alternatives: ["pull-up", "lat-pulldown"], demo: NONE,
  },
  {
    id: "lat-pulldown", name: "Lat Pulldown", category: "upper", muscles: ["Lats", "Biceps"],
    equipment: ["Cable machine"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Thighs locked under the pad", "Pull the bar to the upper chest", "Elbows down and back", "Full stretch at the top"],
    mistakes: ["Leaning way back", "Pulling behind the neck"], alternatives: ["pull-up"], demo: NONE,
  },
  {
    id: "db-row", name: "Dumbbell Row", category: "upper", muscles: ["Lats", "Mid-back", "Rear delts", "Biceps"],
    equipment: ["Dumbbell", "Bench"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Hand and knee on the bench, back flat", "Pull toward the hip", "Pause at the top", "Full stretch at the bottom"],
    mistakes: ["Twisting to heave the weight", "Pulling to the chest with a flared elbow"],
    alternatives: ["chest-supported-row", "seated-cable-row"], demo: NONE,
  },
  {
    id: "chest-supported-row", name: "Chest-Supported Row", category: "upper", muscles: ["Mid-back", "Lats", "Rear delts"],
    equipment: ["Dumbbells", "Incline bench"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Chest on a 30–45° bench", "Row elbows back", "Squeeze shoulder blades 1 s"], mistakes: ["Lifting the chest off the pad"],
    alternatives: ["db-row", "seated-cable-row"], demo: NONE,
  },
  {
    id: "seated-cable-row", name: "Seated Cable Row", category: "upper", muscles: ["Mid-back", "Lats", "Biceps"],
    equipment: ["Cable machine"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Tall chest", "Pull to the belly button", "Shoulder blades back, then arms", "Full stretch forward"],
    mistakes: ["Rocking the torso", "Shrugging"], alternatives: ["chest-supported-row", "db-row"], demo: NONE,
  },
  // ---------- Arms ----------
  {
    id: "ez-curl", name: "EZ-Bar Curl", category: "upper", muscles: ["Biceps"],
    equipment: ["EZ bar"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Elbows pinned at the sides", "Curl up, squeeze", "3 s down"], mistakes: ["Swinging the hips", "Elbows drifting forward"],
    alternatives: ["db-curl", "cable-curl"], demo: NONE,
  },
  {
    id: "db-curl", name: "Dumbbell Curl", category: "upper", muscles: ["Biceps"],
    equipment: ["Dumbbells"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Turn the palm up as you curl", "Elbows still", "Slow lowering"], mistakes: ["Momentum"],
    alternatives: ["ez-curl", "cable-curl"], demo: NONE,
  },
  {
    id: "incline-db-curl", name: "Incline Dumbbell Curl", category: "upper", muscles: ["Biceps (long head)"],
    equipment: ["Dumbbells", "Incline bench"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Bench at 45–60°", "Arms hang straight down behind the body", "Curl without moving the elbows"],
    mistakes: ["Elbows swinging forward"], alternatives: ["db-curl"], demo: NONE,
  },
  {
    id: "hammer-curl", name: "Hammer Curl", category: "upper", muscles: ["Brachialis", "Forearms", "Biceps"],
    equipment: ["Dumbbells"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Thumbs up the whole time", "Curl across the body or straight up"], mistakes: ["Swinging"],
    alternatives: ["db-curl"], demo: NONE,
  },
  {
    id: "cable-curl", name: "Cable Curl", category: "upper", muscles: ["Biceps"],
    equipment: ["Cable"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Constant tension", "Squeeze at the top"], mistakes: ["Leaning back"], alternatives: ["ez-curl"], demo: NONE,
  },
  {
    id: "triceps-pushdown", name: "Triceps Pushdown", category: "upper", muscles: ["Triceps"],
    equipment: ["Cable", "Rope or bar"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Elbows pinned to the sides", "Lock out hard, spread the rope", "Control up to 90°"],
    mistakes: ["Elbows flaring", "Leaning over the stack"], alternatives: ["overhead-triceps-extension", "dip"], demo: NONE,
  },
  {
    id: "overhead-triceps-extension", name: "Overhead Triceps Extension", category: "upper", muscles: ["Triceps (long head)"],
    equipment: ["Cable or dumbbell"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Elbows pointing forward/up, close to the head", "Deep stretch behind the head", "Lock out"],
    mistakes: ["Elbows flaring wide", "Arching the lower back"], alternatives: ["triceps-pushdown"], demo: NONE,
  },
  {
    id: "skull-crusher", name: "EZ-Bar Skull Crusher", category: "upper", muscles: ["Triceps"],
    equipment: ["EZ bar", "Bench"], difficulty: "intermediate", tracking: "weight_reps",
    cues: ["Lower to just behind the head", "Upper arms stay angled back", "Extend without flaring"],
    mistakes: ["Elbows flaring", "Too heavy"], alternatives: ["overhead-triceps-extension"], demo: NONE,
  },
  // ---------- Lower ----------
  {
    id: "back-squat", name: "Back Squat", category: "lower", muscles: ["Quads", "Glutes", "Adductors", "Core"],
    equipment: ["Barbell", "Rack"], difficulty: "intermediate", tracking: "weight_reps",
    cues: ["Bar on the upper traps", "Big breath, brace before every rep", "Knees track over toes", "Full depth", "Chest and hips rise together"],
    mistakes: ["Losing the brace at the bottom", "Knees caving in", "Hips shooting up first", "Cutting depth as it gets heavy"],
    alternatives: ["safety-bar-squat", "goblet-squat", "leg-press"], demo: NONE,
    forLimit: { wrist: "No barbell front squats (wrist)." },
  },
  {
    id: "safety-bar-squat", name: "Safety-Bar Squat", category: "lower", muscles: ["Quads", "Glutes", "Upper back"],
    equipment: ["Safety squat bar", "Rack"], difficulty: "intermediate", tracking: "weight_reps",
    cues: ["Handles forward, chest up", "Brace", "Full depth"], mistakes: ["Getting folded forward"],
    alternatives: ["back-squat", "goblet-squat"], demo: NONE,
  },
  {
    id: "goblet-squat", name: "Goblet Squat", category: "lower", muscles: ["Quads", "Glutes", "Core"],
    equipment: ["Dumbbell or kettlebell"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Weight at the chest, elbows down", "Sit between the hips", "Pause at the bottom"], mistakes: ["Heels lifting"],
    alternatives: ["back-squat", "leg-press"], demo: NONE,
  },
  {
    id: "leg-press", name: "Leg Press", category: "lower", muscles: ["Quads", "Glutes"],
    equipment: ["Machine"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Feet shoulder width, mid-platform", "Lower until the knees reach about 90° or deeper without the hips curling up", "Don't lock the knees hard"],
    mistakes: ["Lower back peeling off the pad"], alternatives: ["back-squat", "goblet-squat"], demo: NONE,
  },
  {
    id: "deadlift", name: "Trap-Bar Deadlift", category: "lower", muscles: ["Glutes", "Hamstrings", "Quads", "Back", "Grip"],
    equipment: ["Trap bar (or straight bar)"], difficulty: "intermediate", tracking: "weight_reps",
    cues: ["Handles over mid-foot", "Pull the slack out before it leaves the floor", "Brace", "Push the floor away", "Stand tall, don't lean back"],
    mistakes: ["Jerking it off the floor", "Rounding the lower back", "Hyperextending at the top"],
    alternatives: ["romanian-deadlift", "kb-deadlift"], demo: NONE,
    tip: "Straight barbell is fine too. Log which bar you used in notes.",
  },
  {
    id: "romanian-deadlift", name: "Romanian Deadlift", category: "lower", muscles: ["Hamstrings", "Glutes"],
    equipment: ["Barbell or dumbbells"], difficulty: "intermediate", tracking: "weight_reps",
    cues: ["Soft knees, push the hips back", "Bar slides down the thighs", "Stop at a big hamstring stretch", "Back flat"],
    mistakes: ["Turning it into a squat", "Rounding to reach lower"], alternatives: ["deadlift", "leg-curl"], demo: NONE,
  },
  {
    id: "kb-deadlift", name: "Kettlebell Deadlift", category: "lower", muscles: ["Glutes", "Hamstrings"],
    equipment: ["Kettlebell"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Bell between the feet", "Hinge, flat back", "Stand tall"], mistakes: ["Squatting it"], alternatives: ["deadlift"], demo: NONE,
  },
  {
    id: "bulgarian-split-squat", name: "Bulgarian Split Squat", category: "lower", muscles: ["Quads", "Glutes"],
    equipment: ["Dumbbells", "Bench"], difficulty: "intermediate", tracking: "weight_reps",
    cues: ["Back foot on a bench", "Front foot far enough that the heel stays down", "Drop the back knee straight down", "Drive through the front heel"],
    mistakes: ["Front knee caving", "Bouncing"], alternatives: ["reverse-lunge", "step-up"], demo: NONE,
  },
  {
    id: "walking-lunge", name: "Walking Lunge", category: "lower", muscles: ["Quads", "Glutes"],
    equipment: ["Bodyweight or dumbbells"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Long enough step that the shin stays near vertical", "Back knee kisses the floor", "Tall torso", "Drive through the front heel"],
    mistakes: ["Short choppy steps", "Knee caving", "Slamming the back knee"], alternatives: ["reverse-lunge", "sandbag-lunge"], demo: NONE,
  },
  {
    id: "reverse-lunge", name: "Reverse Lunge", category: "lower", muscles: ["Quads", "Glutes"],
    equipment: ["Dumbbells"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Step back, drop the knee", "Most weight on the front foot", "Drive back up"], mistakes: ["Leaning forward"],
    alternatives: ["walking-lunge", "bulgarian-split-squat"], demo: NONE,
  },
  {
    id: "step-up", name: "Step-up", category: "lower", muscles: ["Quads", "Glutes"],
    equipment: ["Box", "Dumbbells"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Whole foot on the box", "Drive through the top leg only", "Control down"], mistakes: ["Pushing off the bottom foot"],
    alternatives: ["bulgarian-split-squat"], demo: NONE,
  },
  {
    id: "hip-thrust", name: "Hip Thrust", category: "lower", muscles: ["Glutes"],
    equipment: ["Barbell", "Bench"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Upper back on the bench", "Chin tucked", "Drive hips up, squeeze 1 s", "Shins vertical at the top"],
    mistakes: ["Arching the lower back to finish"], alternatives: ["romanian-deadlift"], demo: NONE,
  },
  {
    id: "leg-curl", name: "Leg Curl", category: "lower", muscles: ["Hamstrings"],
    equipment: ["Machine"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Hips pinned", "Curl all the way", "3 s lowering"], mistakes: ["Hips lifting"], alternatives: ["romanian-deadlift"], demo: NONE,
  },
  {
    id: "calf-raise", name: "Calf Raise", category: "lower", muscles: ["Calves", "Achilles"],
    equipment: ["Step", "Dumbbell or machine"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Full stretch at the bottom (pause 1 s)", "Up onto the big toe", "Slow down"], mistakes: ["Bouncing"],
    alternatives: [], demo: NONE, tip: "Running insurance: strong calves and Achilles handle the mileage ramp.",
  },
  {
    id: "kb-swing", name: "Kettlebell Swing", category: "lower", muscles: ["Glutes", "Hamstrings", "Core"],
    equipment: ["Kettlebell"], difficulty: "intermediate", tracking: "weight_reps",
    cues: ["Hinge, not squat", "Snap the hips", "Bell floats to chest height", "Arms are ropes"],
    mistakes: ["Lifting with the arms", "Squatting the swing"], alternatives: ["romanian-deadlift"], demo: NONE,
  },
  {
    id: "box-jump", name: "Box Jump", category: "lower", muscles: ["Quads", "Glutes", "Power"],
    equipment: ["Box"], difficulty: "intermediate", tracking: "reps",
    cues: ["Swing the arms", "Land soft and quiet", "Step down, don't jump down"], mistakes: ["Box too high"],
    alternatives: ["broad-jump"], demo: NONE,
  },
  {
    id: "broad-jump", name: "Broad Jump", category: "lower", muscles: ["Glutes", "Quads", "Power"],
    equipment: ["Bodyweight"], difficulty: "intermediate", tracking: "reps",
    cues: ["Big arm swing", "Jump out, not up", "Stick the landing"], mistakes: ["Landing stiff-legged"],
    alternatives: ["box-jump"], demo: NONE,
  },
  // ---------- Core ----------
  {
    id: "pallof-press", name: "Pallof Press", category: "core", muscles: ["Obliques", "Deep core"],
    equipment: ["Cable or band"], difficulty: "beginner", tracking: "reps",
    cues: ["Side-on to the anchor", "Press straight out, hold 2 s", "Don't let it rotate you", "Ribs down, glutes tight"],
    mistakes: ["Hips or shoulders turning", "Too heavy"], alternatives: ["cable-chop", "side-plank"], demo: NONE,
    tip: "Replaces Russian twists.",
  },
  {
    id: "cable-chop", name: "Cable Chop", category: "core", muscles: ["Obliques", "Core"],
    equipment: ["Cable"], difficulty: "beginner", tracking: "reps",
    cues: ["High to low across the body", "Rotate through the upper back, hips stable", "Arms long"], mistakes: ["Pulling with the arms only"],
    alternatives: ["pallof-press"], demo: NONE,
  },
  {
    id: "dead-bug", name: "Dead Bug", category: "core", muscles: ["Deep core"],
    equipment: ["Bodyweight"], difficulty: "beginner", tracking: "reps",
    cues: ["Lower back pressed into the floor", "Opposite arm and leg out slowly", "Exhale as you reach"],
    mistakes: ["Moving fast", "Back arching"], alternatives: ["plank"], demo: NONE,
  },
  {
    id: "plank", name: "Plank", category: "core", muscles: ["Core"],
    equipment: ["Bodyweight"], difficulty: "beginner", tracking: "time",
    cues: ["Forearms under shoulders", "Glutes and quads squeezed", "Straight line", "Breathe"], mistakes: ["Hips sagging", "Holding the breath"],
    alternatives: ["dead-bug", "side-plank"], demo: NONE,
  },
  {
    id: "side-plank", name: "Side Plank", category: "core", muscles: ["Obliques"],
    equipment: ["Bodyweight"], difficulty: "beginner", tracking: "time",
    cues: ["Elbow under shoulder", "Hips high", "Straight line"], mistakes: ["Hips dropping"], alternatives: ["pallof-press"], demo: NONE,
  },
  {
    id: "hanging-knee-raise", name: "Hanging Knee Raise", category: "core", muscles: ["Lower abs", "Hip flexors", "Grip"],
    equipment: ["Pull-up bar"], difficulty: "intermediate", tracking: "reps",
    cues: ["Dead hang, no swing", "Curl the pelvis up, knees to chest", "Slow down"], mistakes: ["Swinging", "Just lifting the legs without curling"],
    alternatives: ["dead-bug"], demo: NONE,
  },
  {
    id: "ab-wheel", name: "Ab Wheel Rollout", category: "core", muscles: ["Abs", "Lats"],
    equipment: ["Ab wheel"], difficulty: "intermediate", tracking: "reps",
    cues: ["From the knees", "Ribs down, glutes tight", "Roll out only as far as the back stays flat"], mistakes: ["Lower back sagging"],
    alternatives: ["plank", "dead-bug"], demo: NONE,
  },
  // ---------- Running ----------
  {
    id: "easy-run", name: "Easy Run (Zone 2)", category: "run", muscles: ["Aerobic base"],
    equipment: ["Running shoes", "Apple Watch"], difficulty: "beginner", tracking: "duration",
    cues: ["Full sentences possible", "Short quick steps under the body", "Relaxed shoulders", "Walk breaks are allowed"],
    mistakes: ["Running easy days too fast", "Overstriding"], alternatives: ["incline-walk", "bike-erg", "skierg"], demo: NONE,
  },
  {
    id: "run-walk", name: "Run-Walk Intervals", category: "run", muscles: ["Aerobic base", "Tendons and bones"],
    equipment: ["Running shoes", "Apple Watch"], difficulty: "beginner", tracking: "duration",
    cues: ["Run segments easy and conversational", "Walk briskly in the breaks", "Same effort start to finish"],
    mistakes: ["Turning the run segments into sprints"], alternatives: ["easy-run", "incline-walk"], demo: NONE,
    tip: "Run-walk is how heavier or returning runners build tendon tolerance without shin splints.",
  },
  {
    id: "long-run", name: "Long Easy Run", category: "run", muscles: ["Aerobic base"],
    equipment: ["Running shoes"], difficulty: "intermediate", tracking: "duration",
    cues: ["Easier than you think", "Fuel and water for runs over 60 min"], mistakes: ["Racing it"],
    alternatives: ["easy-run"], demo: NONE,
  },
  {
    id: "tempo-run", name: "Tempo Run", category: "run", muscles: ["Threshold"],
    equipment: ["Running shoes"], difficulty: "intermediate", tracking: "duration",
    cues: ["Comfortably hard: short phrases only", "Even pace", "Finish feeling you could do 5 more minutes"],
    mistakes: ["Starting too fast"], alternatives: ["skierg", "row"], demo: NONE,
  },
  {
    id: "run-interval", name: "Run Intervals", category: "run", muscles: ["Speed", "VO2 max"],
    equipment: ["Track or treadmill"], difficulty: "intermediate", tracking: "distance_time",
    cues: ["Hit the target pace, not faster", "Same pace on the last rep as the first", "Jog or walk the recovery"],
    mistakes: ["First rep way too fast"], alternatives: ["skierg", "row"], demo: NONE,
  },
  {
    id: "strides", name: "Strides", category: "run", muscles: ["Running form", "Speed"],
    equipment: ["Flat 80–100 m"], difficulty: "beginner", tracking: "check",
    cues: ["Build over 20 s to about 90% speed", "Relaxed face and hands", "Walk back fully recovered"],
    mistakes: ["Sprinting all-out"], alternatives: [], demo: NONE,
  },
  {
    id: "mile-time-trial", name: "1-Mile Time Trial", category: "run", muscles: ["Running benchmark"],
    equipment: ["Track", "Apple Watch"], difficulty: "test", tracking: "distance_time",
    cues: ["First lap should feel almost too easy", "Hold on laps 2 and 3", "Everything on lap 4"],
    mistakes: ["Sprinting the first 200 m like a football conditioning rep"], alternatives: [], demo: NONE,
  },
  {
    id: "5k-time-trial", name: "5 km Time Trial", category: "run", muscles: ["Running benchmark"],
    equipment: ["Track or measured route"], difficulty: "test", tracking: "distance_time",
    cues: ["Start at goal pace, not faster", "Negative split if you can"], mistakes: ["Going out too hard"],
    alternatives: [], demo: NONE,
  },
  {
    id: "incline-walk", name: "Incline Treadmill Walk", category: "engine", muscles: ["Aerobic base", "Calves", "Glutes"],
    equipment: ["Treadmill"], difficulty: "beginner", tracking: "duration",
    cues: ["8–12% incline", "Don't hold the rails", "Conversational effort"], mistakes: ["Holding the handrails"],
    alternatives: ["easy-run", "bike-erg"], demo: NONE,
  },
  // ---------- Engine machines ----------
  {
    id: "skierg", name: "SkiErg", category: "engine", muscles: ["Lats", "Triceps", "Core", "Engine"],
    equipment: ["SkiErg"], difficulty: "beginner", tracking: "distance_time",
    cues: ["Start tall, arms up", "Drive down with a hip hinge and slight knee bend", "Handles finish by the thighs", "Return tall and relaxed"],
    mistakes: ["All arms, no hips", "Squatting too deep", "Too fast in the first 200 m"], alternatives: ["bike-erg", "row"],
    demo: C2("SkiErg"),
  },
  {
    id: "row", name: "Row", category: "engine", muscles: ["Legs", "Back", "Engine"],
    equipment: ["Rower"], difficulty: "beginner", tracking: "distance_time",
    cues: ["Drive: legs, then body, then arms", "Recovery: arms, body, legs", "24–30 strokes/min for tests"],
    mistakes: ["Arms first", "Knees up before the hands pass", "Rushing the slide"], alternatives: ["bike-erg", "skierg"],
    demo: C2("rowing"), forLimit: { tailbone: "Stop if the seat irritates the tailbone area and switch to the bike." },
  },
  {
    id: "bike-erg", name: "Assault / Bike Erg", category: "engine", muscles: ["Legs", "Engine"],
    equipment: ["Air bike or bike erg"], difficulty: "beginner", tracking: "duration",
    cues: ["Push and pull with arms and legs", "Seat high enough for a slight knee bend"], mistakes: ["All-out in the first 30 s"],
    alternatives: ["row", "skierg"], demo: NONE,
  },
  {
    id: "jump-rope", name: "Jump Rope", category: "engine", muscles: ["Calves", "Coordination"],
    equipment: ["Jump rope"], difficulty: "beginner", tracking: "time",
    cues: ["Small bounces", "Wrists turn the rope"], mistakes: ["Jumping too high"], alternatives: [], demo: NONE,
  },
  // ---------- HYROX stations ----------
  {
    id: "sled-push", name: "Sled Push", category: "station", muscles: ["Quads", "Glutes", "Calves", "Engine"],
    equipment: ["Sled", "Plates"], difficulty: "intermediate", tracking: "distance_time",
    cues: ["Body at about 45°", "Short, fast, powerful steps", "Drive through the balls of the feet", "Never stop: restarting costs the most"],
    mistakes: ["Too upright", "Long steps", "Stopping to rest"], alternatives: ["leg-press"], demo: HYROX,
    tip: "HYROX Open men: 50 m at 152 kg (335 lb) including the sled.",
  },
  {
    id: "sled-pull", name: "Sled Pull", category: "station", muscles: ["Back", "Biceps", "Grip", "Legs"],
    equipment: ["Sled", "Rope"], difficulty: "intermediate", tracking: "distance_time",
    cues: ["Athletic stance, sit back", "Hand over hand with legs and back", "Constant rope tension", "Rope to the side"],
    mistakes: ["Arms only", "Straight legs", "Slack rope between pulls"], alternatives: ["seated-cable-row"], demo: HYROX,
    tip: "HYROX Open men: 50 m at 103 kg (227 lb) including the sled.",
  },
  {
    id: "burpee-broad-jump", name: "Burpee Broad Jump", category: "station", muscles: ["Full body", "Engine"],
    equipment: ["Bodyweight"], difficulty: "intermediate", tracking: "distance_time",
    cues: ["Chest and thighs to the floor", "Step or jump the feet in", "Jump forward with both feet", "Steady rhythm over big jumps"],
    mistakes: ["Max-effort jumps that wreck the legs", "Standing all the way up between reps"], alternatives: ["broad-jump"], demo: HYROX,
    tip: "HYROX: 80 m.", forLimit: { wrist: "Check your wrist when the hands land; land on fists if needed." },
  },
  {
    id: "farmers-carry", name: "Farmer's Carry", category: "station", muscles: ["Grip", "Traps", "Core", "Legs"],
    equipment: ["Kettlebells or dumbbells"], difficulty: "beginner", tracking: "distance_time",
    cues: ["Tall, shoulders down", "Quick short steps", "Crush the handles"], mistakes: ["Shrugging", "Strolling"],
    alternatives: ["suitcase-carry"], demo: HYROX, tip: "HYROX Open men: 200 m with 2 × 24 kg (53 lb).",
  },
  {
    id: "suitcase-carry", name: "Suitcase Carry", category: "core", muscles: ["Obliques", "Grip"],
    equipment: ["Kettlebell or dumbbell"], difficulty: "beginner", tracking: "distance_time",
    cues: ["One weight, stay perfectly upright", "Switch hands halfway"], mistakes: ["Leaning toward the weight"],
    alternatives: ["farmers-carry"], demo: NONE,
  },
  {
    id: "sandbag-lunge", name: "Sandbag Lunges", category: "station", muscles: ["Quads", "Glutes", "Engine"],
    equipment: ["Sandbag"], difficulty: "intermediate", tracking: "distance_time",
    cues: ["Bag across the upper back and shoulders", "Back knee touches the ground every rep", "Tall torso", "Steady rhythm"],
    mistakes: ["Knee not touching (no-rep)", "Leaning forward"], alternatives: ["walking-lunge"], demo: HYROX,
    tip: "HYROX Open men: 100 m with a 20 kg (44 lb) bag.",
  },
  {
    id: "wall-ball", name: "Wall Balls", category: "station", muscles: ["Legs", "Shoulders", "Engine"],
    equipment: ["6 kg ball", "3 m target"], difficulty: "intermediate", tracking: "reps",
    cues: ["Ball at chin, elbows under it", "Squat below parallel", "Drive and throw in one motion", "Catch straight into the next squat"],
    mistakes: ["Arms doing the throw", "Resting at the top", "Shallow squats (no-rep)"], alternatives: ["goblet-squat"], demo: HYROX,
    tip: "HYROX Open: 100 reps. Men 6 kg (14 lb) to 3 m; women 4 kg (9 lb) to 2.7 m.", forLimit: { wrist: "If the catch bothers your wrist, catch with your hands more under the ball." },
  },
  // ---------- Reformer Pilates ----------
  {
    id: "reformer-footwork", name: "Reformer Footwork", category: "lower", muscles: ["Legs", "Core", "Alignment"],
    equipment: ["Reformer"], difficulty: "beginner", tracking: "reps",
    cues: ["Lie on the carriage, head on the headrest, shoulders against the blocks", "Neutral spine, ribs soft", "Press out to straight legs without locking, return with control", "Positions: heels, toes, open V, wide second"],
    mistakes: ["Slamming the carriage home", "Lower back arching as the springs pull"], alternatives: ["reformer-bridge"], demo: { source: "Demo not added yet" },
  },
  {
    id: "reformer-hundred", name: "The Hundred", category: "core", muscles: ["Deep core", "Breathing"],
    equipment: ["Reformer (straps)"], difficulty: "intermediate", tracking: "reps",
    cues: ["Straps in hands, curl head and shoulders up", "Legs tabletop (easier) or extended at 45°", "Pump the arms: breathe in 5, out 5, ten times"],
    mistakes: ["Neck doing the work", "Legs too low for your core"], alternatives: ["dead-bug"], demo: { source: "Demo not added yet" },
  },
  {
    id: "reformer-bridge", name: "Bridging on the Footbar", category: "lower", muscles: ["Glutes", "Hamstrings"],
    equipment: ["Reformer"], difficulty: "beginner", tracking: "reps",
    cues: ["Feet on the footbar, roll the spine up bone by bone", "Hold the top, then press the carriage out and in", "Roll down slowly"],
    mistakes: ["Arching instead of using the glutes"], alternatives: ["hip-thrust"], demo: { source: "Demo not added yet" },
  },
  {
    id: "reformer-feet-in-straps", name: "Feet in Straps (Frogs, Circles, Openings)", category: "lower", muscles: ["Inner thighs", "Hamstrings", "Core"],
    equipment: ["Reformer (straps)"], difficulty: "beginner", tracking: "reps",
    cues: ["Straps on the arches, pelvis still", "Frogs: heels together, knees open, press out", "Circles: small and controlled both directions"],
    mistakes: ["Pelvis rocking", "Rushing"], alternatives: ["dead-bug"], demo: { source: "Demo not added yet" },
  },
  {
    id: "reformer-rowing", name: "Seated Rowing Series", category: "upper", muscles: ["Back", "Shoulders", "Posture"],
    equipment: ["Reformer (straps)"], difficulty: "beginner", tracking: "reps",
    cues: ["Sit tall facing the back or front of the reformer", "Lead with the elbows, shoulders down", "Spine stays long the whole time"],
    mistakes: ["Shrugging", "Leaning back to pull"], alternatives: ["seated-cable-row"], demo: { source: "Demo not added yet" },
  },
  {
    id: "reformer-chest-expansion", name: "Kneeling Chest Expansion", category: "upper", muscles: ["Upper back", "Triceps", "Core"],
    equipment: ["Reformer (straps)"], difficulty: "beginner", tracking: "reps",
    cues: ["Kneel facing the straps, hips over knees", "Press the straps back past the hips", "Look left and right at the back, then return"],
    mistakes: ["Sitting back on the heels", "Arching the lower back"], alternatives: ["face-pull"], demo: { source: "Demo not added yet" },
  },
  {
    id: "reformer-pulling-straps", name: "Pulling Straps (Long Box)", category: "upper", muscles: ["Lats", "Back extensors"],
    equipment: ["Reformer", "Long box"], difficulty: "intermediate", tracking: "reps",
    cues: ["Lie face down on the long box, chest past the edge", "Pull the straps down to the hips as the chest lifts", "Return slowly"],
    mistakes: ["Cranking the neck up"], alternatives: ["lat-pulldown"], demo: { source: "Demo not added yet" },
  },
  {
    id: "reformer-short-box", name: "Short Box Series", category: "core", muscles: ["Abs", "Obliques", "Spine mobility"],
    equipment: ["Reformer", "Short box"], difficulty: "intermediate", tracking: "reps",
    cues: ["Feet under the strap, sit tall", "Round back, flat back, twist, side-to-side", "Move from the deep core"],
    mistakes: ["Hooking the feet hard instead of using the abs"], alternatives: ["dead-bug"], demo: { source: "Demo not added yet" },
  },
  {
    id: "reformer-long-stretch", name: "Long Stretch Series (Plank, Up Stretch, Elephant)", category: "core", muscles: ["Core", "Shoulders", "Hamstrings"],
    equipment: ["Reformer"], difficulty: "intermediate", tracking: "reps",
    cues: ["Hands on the footbar, plank on the carriage", "Move the carriage with the shoulders, body stays still", "Elephant: hips high, press the carriage with the legs"],
    mistakes: ["Sagging hips", "Shoulders creeping to the ears"], alternatives: ["plank"], demo: { source: "Demo not added yet" },
    forLimit: { wrist: "Hands on the footbar load the wrist like a push-up. Use fists or handles if needed." },
  },
  {
    id: "reformer-knee-stretch", name: "Knee Stretches", category: "core", muscles: ["Abs", "Hip flexors", "Glutes"],
    equipment: ["Reformer"], difficulty: "intermediate", tracking: "reps",
    cues: ["Kneel on the carriage, hands on the footbar", "Round, flat back and knees-off versions", "Push back with the legs, the upper body stays still"],
    mistakes: ["Moving the whole body instead of just the legs"], alternatives: ["dead-bug"], demo: { source: "Demo not added yet" },
  },
  {
    id: "reformer-scooter", name: "Scooter", category: "lower", muscles: ["Glutes", "Balance"],
    equipment: ["Reformer"], difficulty: "intermediate", tracking: "reps",
    cues: ["Standing foot on the platform, other knee on the carriage", "Press the carriage back with the glute", "Square hips, long spine"],
    mistakes: ["Twisting the pelvis"], alternatives: ["reverse-lunge"], demo: { source: "Demo not added yet" },
  },
  {
    id: "reformer-side-split", name: "Side Splits", category: "lower", muscles: ["Inner and outer thighs", "Balance"],
    equipment: ["Reformer"], difficulty: "intermediate", tracking: "reps",
    cues: ["One foot on the platform, one on the carriage, side-on", "Slide out and squeeze back together with control", "Arms out for balance"],
    mistakes: ["Letting the springs snap you in"], alternatives: ["walking-lunge"], demo: { source: "Demo not added yet" },
  },
  {
    id: "reformer-teaser", name: "Teaser", category: "core", muscles: ["Abs", "Hip flexors", "Control"],
    equipment: ["Reformer (straps)"], difficulty: "advanced", tracking: "reps",
    cues: ["Roll up into a V, legs at 45°", "Hold, roll down one bone at a time", "Bent knees is the easier version"],
    mistakes: ["Throwing the body up with momentum"], alternatives: ["reformer-hundred"], demo: { source: "Demo not added yet" },
  },
  {
    id: "reformer-mermaid", name: "Mermaid Stretch", category: "mobility", muscles: ["Sides", "Spine", "Shoulders"],
    equipment: ["Reformer"], difficulty: "beginner", tracking: "reps",
    cues: ["Sit side-on, one hand on the footbar", "Slide the carriage out and reach overhead into a side bend", "Breathe into the stretched side"],
    mistakes: ["Collapsing forward"], alternatives: ["mobility-flow"], demo: { source: "Demo not added yet" },
  },
  // ---------- Physique extras ----------
  {
    id: "arnold-press", name: "Arnold Press", category: "upper", muscles: ["Front and side delts", "Triceps"],
    equipment: ["Dumbbells"], difficulty: "intermediate", tracking: "weight_reps",
    cues: ["Start palms facing you at chin height", "Rotate and press overhead", "Reverse it on the way down"], mistakes: ["Arching the back"],
    alternatives: ["db-shoulder-press"], demo: { source: "Demo not added yet" },
  },
  {
    id: "leg-extension", name: "Leg Extension", category: "lower", muscles: ["Quads"],
    equipment: ["Machine"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Knee lined up with the machine's pivot", "Squeeze 1 s at the top", "3 s down"], mistakes: ["Kicking the weight up"],
    alternatives: ["goblet-squat"], demo: { source: "Demo not added yet" },
  },
  {
    id: "hack-squat", name: "Hack Squat", category: "lower", muscles: ["Quads", "Glutes"],
    equipment: ["Machine"], difficulty: "intermediate", tracking: "weight_reps",
    cues: ["Back flat on the pad", "Deep, controlled reps", "Drive through the whole foot"], mistakes: ["Half reps"],
    alternatives: ["leg-press", "back-squat"], demo: { source: "Demo not added yet" },
  },
  {
    id: "preacher-curl", name: "Preacher Curl", category: "upper", muscles: ["Biceps"],
    equipment: ["EZ bar or dumbbell", "Preacher bench"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Armpits snug on the pad", "Full stretch at the bottom, no bounce", "Squeeze at the top"], mistakes: ["Lifting the elbows off the pad"],
    alternatives: ["incline-db-curl", "ez-curl"], demo: { source: "Demo not added yet" },
  },
  {
    id: "shrug", name: "Dumbbell Shrug", category: "upper", muscles: ["Traps"],
    equipment: ["Dumbbells"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Straight up toward the ears", "Pause 1 s at the top"], mistakes: ["Rolling the shoulders"], alternatives: ["farmers-carry"], demo: { source: "Demo not added yet" },
  },
  {
    id: "cable-crunch", name: "Cable Crunch", category: "core", muscles: ["Abs"],
    equipment: ["Cable", "Rope"], difficulty: "beginner", tracking: "weight_reps",
    cues: ["Kneel, rope by the head", "Curl the ribs toward the hips", "Hips stay still"], mistakes: ["Sitting back with the hips"],
    alternatives: ["hanging-knee-raise"], demo: { source: "Demo not added yet" },
  },
  {
    id: "hanging-leg-raise", name: "Hanging Leg Raise", category: "core", muscles: ["Lower abs", "Hip flexors"],
    equipment: ["Pull-up bar"], difficulty: "advanced", tracking: "reps",
    cues: ["Straight legs to bar height or higher", "Curl the pelvis at the top", "No swinging"], mistakes: ["Swinging"],
    alternatives: ["hanging-knee-raise"], demo: { source: "Demo not added yet" },
  },
  // ---------- Functional fitness / CrossFit-style ----------
  {
    id: "db-hang-clean", name: "Dumbbell Hang Clean", category: "lower", muscles: ["Hips", "Traps", "Power"],
    equipment: ["Dumbbells"], difficulty: "intermediate", tracking: "weight_reps",
    cues: ["Dumbbells at the thighs, hinge", "Jump and shrug, pull elbows high", "Catch on the shoulders with neutral wrists, ride into a quarter squat"],
    mistakes: ["Curling the weight up", "Slow hips"], alternatives: ["kb-swing"], demo: { source: "Demo not added yet" },
    forLimit: { wrist: "A wrist-friendly clean: neutral grip, no barbell front rack." },
  },
  {
    id: "db-snatch", name: "Dumbbell Snatch", category: "lower", muscles: ["Hips", "Shoulders", "Power"],
    equipment: ["Dumbbell"], difficulty: "intermediate", tracking: "weight_reps",
    cues: ["Dumbbell between the feet", "Explode up, keep it close", "Punch overhead and lock out, stand tall"], mistakes: ["Pressing it out instead of punching", "Rounding the back at the start"],
    alternatives: ["kb-swing"], demo: { source: "Demo not added yet" },
  },
  {
    id: "db-thruster", name: "Dumbbell Thruster", category: "lower", muscles: ["Legs", "Shoulders", "Engine"],
    equipment: ["Dumbbells"], difficulty: "intermediate", tracking: "weight_reps",
    cues: ["Dumbbells on the shoulders, neutral grip", "Squat, then drive up and press in one motion", "Lock out overhead"], mistakes: ["Pressing after the legs stop"],
    alternatives: ["wall-ball"], demo: { source: "Demo not added yet" },
  },
  {
    id: "db-push-press", name: "Dumbbell Push Press", category: "upper", muscles: ["Shoulders", "Triceps", "Legs"],
    equipment: ["Dumbbells"], difficulty: "intermediate", tracking: "weight_reps",
    cues: ["Short dip, drive with the legs", "Press to lockout", "Control down to the shoulders"], mistakes: ["Dipping too deep"],
    alternatives: ["db-shoulder-press"], demo: { source: "Demo not added yet" },
  },
  {
    id: "db-overhead-lunge", name: "Dumbbell Overhead Lunge", category: "lower", muscles: ["Legs", "Shoulders", "Core"],
    equipment: ["Dumbbell"], difficulty: "intermediate", tracking: "reps",
    cues: ["Lock the arm overhead, biceps by the ear", "Lunge with a tall torso", "Switch arms halfway"], mistakes: ["Arm drifting forward"],
    alternatives: ["walking-lunge"], demo: { source: "Demo not added yet" },
  },
  {
    id: "double-under", name: "Double-Unders", category: "engine", muscles: ["Calves", "Coordination"],
    equipment: ["Speed rope"], difficulty: "intermediate", tracking: "reps",
    cues: ["Tall, small bounce", "Fast wrists, elbows by the sides", "One slightly higher jump per two turns"], mistakes: ["Piking the legs", "Big arm circles"],
    alternatives: ["jump-rope"], demo: { source: "Demo not added yet" },
  },
  {
    id: "toes-to-bar", name: "Toes-to-Bar", category: "core", muscles: ["Abs", "Lats", "Grip"],
    equipment: ["Pull-up bar"], difficulty: "advanced", tracking: "reps",
    cues: ["Active hang, push the bar back as the toes come up", "Use the kip rhythm once strict ones are solid", "Toes touch the bar"], mistakes: ["Swinging out of control"],
    alternatives: ["hanging-knee-raise"], demo: { source: "Demo not added yet" },
  },
  {
    id: "chest-to-bar", name: "Chest-to-Bar Pull-up", category: "upper", muscles: ["Lats", "Back"],
    equipment: ["Pull-up bar"], difficulty: "advanced", tracking: "reps",
    cues: ["Pull the chest to the bar, not the chin", "Butterfly or kipping once strict strength is there"], mistakes: ["Chin-only reps (no-rep in competition)"],
    alternatives: ["pull-up"], demo: { source: "Demo not added yet" },
  },
  {
    id: "handstand-push-up", name: "Handstand Push-up (or Pike Push-up)", category: "upper", muscles: ["Shoulders", "Triceps"],
    equipment: ["Wall", "Mat"], difficulty: "advanced", tracking: "reps",
    cues: ["Hands just outside shoulder width, head to a mat", "Press to lockout, body straight", "Pike push-ups on a box are the scaled version"], mistakes: ["Head too far in front of the hands"],
    alternatives: ["db-shoulder-press"], demo: { source: "Demo not added yet" },
    forLimit: { wrist: "Loads the wrist in extension like a push-up. Use parallettes if it bothers your wrist." },
  },
  {
    id: "rope-climb", name: "Rope Climb", category: "upper", muscles: ["Grip", "Back", "Arms"],
    equipment: ["Rope"], difficulty: "advanced", tracking: "reps",
    cues: ["Wrap the rope with the feet (J-hook or S-wrap)", "Stand up on the feet, then reach", "Come down hand over hand"], mistakes: ["Arms-only climbing"],
    alternatives: ["pull-up"], demo: { source: "Demo not added yet" },
  },
  {
    id: "burpee", name: "Burpee", category: "engine", muscles: ["Full body"],
    equipment: ["Bodyweight"], difficulty: "beginner", tracking: "reps",
    cues: ["Chest to the floor", "Feet in, stand, small jump and clap overhead", "Steady rhythm"], mistakes: ["Going out too fast"],
    alternatives: ["burpee-broad-jump"], demo: { source: "Demo not added yet" },
  },
  {
    id: "bar-muscle-up", name: "Bar Muscle-up", category: "upper", muscles: ["Lats", "Chest", "Triceps"],
    equipment: ["Pull-up bar"], difficulty: "advanced", tracking: "reps",
    cues: ["Big kip, pull the bar to the hips", "Turn over fast and press to lockout", "Progress from chest-to-bar first"], mistakes: ["Chicken-winging one arm over"],
    alternatives: ["chest-to-bar"], demo: { source: "Demo not added yet" },
  },
  {
    id: "metcon-for-time", name: "Conditioning: For Time", category: "engine", muscles: ["Engine"],
    equipment: ["See workout"], difficulty: "intermediate", tracking: "time",
    cues: ["Read the whole workout before you start", "First round at 80%", "Break sets early, rest short"], mistakes: ["Redlining in the first two minutes"],
    alternatives: [], demo: { source: "Workout of the day" },
  },
  {
    id: "metcon-amrap", name: "Conditioning: AMRAP", category: "engine", muscles: ["Engine"],
    equipment: ["See workout"], difficulty: "intermediate", tracking: "reps",
    cues: ["As many rounds as possible in the time cap", "Steady pace you can hold", "Log full rounds (extra reps in notes)"], mistakes: ["Sprinting round one"],
    alternatives: [], demo: { source: "Workout of the day" },
  },
  {
    id: "emom", name: "Conditioning: EMOM", category: "engine", muscles: ["Engine", "Skill"],
    equipment: ["See workout"], difficulty: "intermediate", tracking: "check",
    cues: ["Every minute on the minute", "Finish the work with time to breathe", "Scale before you fail a minute"], mistakes: ["Picking a load you can't hold to the end"],
    alternatives: [], demo: { source: "Workout of the day" },
  },
  // ---------- Sport / other ----------
  {
    id: "pro-agility", name: "Pro-Agility Shuttle (5-10-5)", category: "sport", muscles: ["Speed", "Change of direction"],
    equipment: ["Cones", "Turf or court"], difficulty: "intermediate", tracking: "distance_time",
    cues: ["Three-point or two-point start straddling the middle line", "5 yd one way, 10 yd back, 5 yd through", "Low hips into every cut", "Touch the line with the hand"],
    mistakes: ["Rounding the cuts", "Standing up out of the turn"], alternatives: ["strides"], demo: NONE,
    tip: "Old-school football fun. Full warm-up first: cold hamstrings pull.",
  },
  {
    id: "sprint-40", name: "40-Yard Dash", category: "sport", muscles: ["Speed"],
    equipment: ["Turf or track"], difficulty: "intermediate", tracking: "distance_time",
    cues: ["Drive phase: push, don't step", "Rise gradually over the first 10 yards", "Run through the line"],
    mistakes: ["Popping straight up", "Cold hamstrings"], alternatives: ["strides"], demo: NONE,
    tip: "Hand-timed or phone-timed. Only after a full warm-up and strides.",
  },
  {
    id: "dead-hang", name: "Dead Hang", category: "upper", muscles: ["Grip", "Shoulders"],
    equipment: ["Pull-up bar"], difficulty: "beginner", tracking: "time",
    cues: ["Full grip, active shoulders", "Breathe"], mistakes: ["Shrugging up to the ears"], alternatives: ["farmers-carry"], demo: NONE,
  },
  {
    id: "basketball", name: "Basketball", category: "sport", muscles: ["Conditioning", "Agility"],
    equipment: ["Court"], difficulty: "beginner", tracking: "duration",
    cues: ["Counts as conditioning", "Warm up the ankles and hips first"], mistakes: ["Skipping the warm-up at 28"],
    alternatives: [], demo: NONE,
  },
  {
    id: "mobility-flow", name: "Mobility Flow", category: "mobility", muscles: ["Hips", "T-spine", "Ankles"],
    equipment: ["Mat"], difficulty: "beginner", tracking: "duration",
    cues: ["Slow and controlled", "Breathe into each position"], mistakes: ["Rushing"], alternatives: [], demo: NONE,
  },
  {
    id: "race-hyrox", name: "HYROX Race", category: "station", muscles: ["Everything"],
    equipment: ["Race day"], difficulty: "test", tracking: "duration",
    cues: ["Run your own race for the first 4 km", "Roxzone: walk in, run out", "Eat and drink to the plan"], mistakes: ["Racing the first sled"],
    alternatives: [], demo: HYROX,
  },
];

export const EXERCISE_MAP = new Map(EXERCISES.map((e) => [e.id, e]));
export const exerciseName = (id: string) => EXERCISE_MAP.get(id)?.name ?? id;

/** The note shown to a specific person: general tip plus anything for their limitations. */
export function personalNote(ex: Exercise, limits: string[] = []): string | undefined {
  const parts = [ex.tip, ...limits.map((l) => ex.forLimit?.[l as keyof NonNullable<Exercise["forLimit"]>])].filter(Boolean) as string[];
  return parts.length ? parts.join(" ") : undefined;
}
