import math
import re


class PhysiologicalBenefitsEngine:
    """
    Physiological Benefits Engine for PULSE Hybrid Athlete OS.
    Generates 5-pillar physiological and biomechanical breakdowns for Garmin workouts,
    grounded strictly in the actual catalog movements or logged exercises performed.
    """

    # Authoritative catalog movement expansions for named KB Flows & conditioning blocks
    CATALOG_WORKOUT_MOVES = (
        (re.compile(r"out\s*(?:&|and)\s*about|9-?move\s*flow|kb_flow_2h_out_about", re.I),
         "Bent-Over Rows, Cleans, Swings, Goblet Squats, Bicep Curls, Overhead Tricep Extensions, Standing Pullovers, Hip-to-Halos, Push-Ups"),
        (re.compile(r"tactical\s*upper|kb_flow_2h_tactical_upper", re.I),
         "Bent-Over Rows, Crush-Grip Strict Press, Overhead Tricep Extensions, Crush Bicep Curls, Reverse Goblet Lunges, Bell-Tap Push-Ups"),
        (re.compile(r"gladiator|kb_flow_2h_gladiator_post", re.I),
         "Two-Hand Swings, Slow KB RDLs, Goblet Kang Squats, Hip-to-Halos, Plank KB Pull-Throughs"),
        (re.compile(r"pyramid|1-?to-?5|kb_flow_2h_pyramid_1_5", re.I),
         "Bent-Over Rows, Dead Cleans, Two-Hand Swings, Goblet Squats, Push-Ups"),
        (re.compile(r"\batlas\b|kb_flow_2h_overhead_atlas", re.I),
         "Two-Hand Swings, Goblet Cleans, Crush-Grip Strict Overhead Press, Overhead Lockout March, Overhead Goblet Squats, Pullovers, Halos, Overhead Static Hold"),
        (re.compile(r"thruster.*(?:carry|engine|flow)|kb_flow_2h_thruster_engine", re.I),
         "Two-Hand Swings, Goblet Thrusters, Overhead Lockout Walk, Bent-Over Gorilla Rows, Crush-Grip Push Press, Overhead Reverse Lunges"),
        (re.compile(r"\bskyline\b|kb_flow_2h_skyline_ladder", re.I),
         "Two-Hand Swings, Crush-Grip Overhead Press, Goblet Squats, Overhead Tricep Extensions, Overhead Lockout Hold"),
        (re.compile(r"swing.*skip\s*gauntlet|rotational\s*press.*skip|kb_flow_2h_swing_skip_gauntlet", re.I),
         "Russian KB Swings, American KB Swings, Skipping, Rotational 1H Clean and Press, Center/Left/Right Reachovers"),
        (re.compile(r"armor\s*(?:&|and)\s*athletic|armor\s*chain|kb_flow_1h_armor_chain", re.I),
         "1H Rows, 1H Cleans, 1H Swings, Racked Squats, Strict Push Press, Overhead Reverse Lunges"),
        (re.compile(r"viking|kb_flow_1h_viking_warrior", re.I),
         "1H Swings, 1H High Pulls, Tactical Cleans, Push Presses, Racked Reverse Lunges"),
        (re.compile(r"dan\s*john|kb_flow_1h_dan_john_grind", re.I),
         "1H Gorilla Rows, 1H Cleans, Strict Overhead Presses, Front Rack Squats, Suitcase March"),
        (re.compile(r"rotational\s*combat|combat\s*(?:&|and)\s*core|kb_flow_1h_combat_core", re.I),
         "Staggered 1H RDL, Clean-to-Thruster, Racked Side Bend, Windmill, Hand-to-Hand Swings, Renegade Row, Push-Ups"),
        (re.compile(r"iron\s*waiter|waiter\s*press|kb_flow_1h_waiter_iron", re.I),
         "1H Swings, 1H Cleans, 1H Strict Overhead Press, Waiter Overhead Walk, Overhead Reverse Lunges"),
        (re.compile(r"valkyrie|snatch\s*(?:&|and)\s*overhead|kb_flow_1h_snatch_lockout", re.I),
         "1H Swings, 1H High Pulls, 1H Snatches, Overhead Press, Overhead Static Hold, Windmills"),
        (re.compile(r"turkish\s*titan|titan\s*press|kb_flow_1h_turkish_titan", re.I),
         "1H Cleans, Clean and Push Press, Overhead Squats, Overhead Lockout Hold, Half Turkish Get-Ups, 1H Rows"),
        (re.compile(r"10-?min\s*hybrid\s*emom|emom_hybrid", re.I),
         "KB Swings, Push-Ups, Goblet Squats, Speed Rope"),
        (re.compile(r"10-?min\s*engine\s*amrap|amrap_hybrid", re.I),
         "KB Swings, Goblet Squats, Push-Ups, Bear Crawl, Plank"),
        (re.compile(r"conditioning\s*chipper|for_time_kb_chipper", re.I),
         "KB Swings, Goblet Squats, Push-Ups, 1H KB Rows"),
    )

    def __init__(self, athlete_weight_kg=None):
        self.weight_kg = athlete_weight_kg

    @staticmethod
    def _valid_weight(val):
        if val is None or isinstance(val, bool):
            return None
        try:
            w = float(val)
        except (TypeError, ValueError):
            return None
        if not math.isfinite(w) or w <= 0:
            return None
        return w

    @classmethod
    def _expand_catalog_moves(cls, raw_text):
        src = str(raw_text or "")
        for rx, moves in cls.CATALOG_WORKOUT_MOVES:
            if rx.search(src):
                return moves
        return ""

    def generate_benefits(self, activity_name, sub_title, duration_min, calories, avg_hr, max_hr, aerobic_te=0.0, anaerobic_te=0.0, weight_kg=None):
        w = self._valid_weight(weight_kg)
        if w is None:
            w = self._valid_weight(self.weight_kg)
        raw_combined = f"{activity_name or ''} {sub_title or ''}"
        expanded_moves = self._expand_catalog_moves(raw_combined)
        text = f"{raw_combined} {expanded_moves}".lower()
        is_native_strength = 'strength' in str(activity_name or '').lower()

        # Determine movement archetypes using word-boundary regexes on actual movements
        is_jump = bool(re.search(r'\b(?:jump|jumps|plyo|plyometrics|hop|hops|skip|skipping|speed\s*rope|jump\s*rope|tuck|box\s*jump|burpee|burpees)\b', text))
        is_ruck = bool(re.search(r'\b(?:ruck|rucking|weighted\s*pack)\b', text))
        is_walk = (not is_ruck) and (not expanded_moves) and bool(re.search(r'\b(?:walk|walking|hike|hiking|stroll)\b', text))
        is_run = (not expanded_moves) and bool(re.search(r'\b(?:run|running|sprint|sprints|jog|jogging|tempo)\b', text))
        is_squat = bool(re.search(r'\b(?:squat|squats|goblet|leg\s*press|lunge|lunges|thruster|thrusters|quad|quads|split\s*squat)\b', text))
        is_deadlift = bool(re.search(r'\b(?:deadlift|deadlifts|rdl|rdls|hinge|hamstring|hamstrings|swing|swings|snatch|snatches|clean|cleans|good\s*morning|hip\s*thrust|kang)\b', text))
        is_v_press = bool(re.search(r'\b(?:overhead|oh\s*press|oh\s*hold|strict\s*press|push\s*press|z-?press|shoulder\s*press|landmine\s*press|thruster|thrusters|waiter|lockout\s*hold|get-?up|get-?ups)\b', text))
        is_h_press = bool(re.search(r'\b(?:bench|floor\s*press|pushup|pushups|push-up|push-ups|dip|dips|chest\s*press|chest\s*fly)\b', text))
        is_triceps = bool(re.search(r'\b(?:tricep|triceps|skullcrusher|pushdown)\b', text))
        is_biceps = bool(re.search(r'\b(?:bicep|biceps|curl|curls)\b', text))
        is_pull = bool(re.search(r'\b(?:row|rows|pendlay|yates|pullup|pullups|pull-up|pull-ups|chin|chins|lat|lats|high\s*pull|high\s*pulls|pullover|pullovers|face\s*pull|halo|halos|clean|cleans|snatch|snatches)\b', text))
        is_core = bool(re.search(r'\b(?:plank|deadbug|pallof|windmill|windmills|side\s*bend|suitcase|march|carry|carries|lockout\s*hold|pull-?through|pull-?throughs|bear\s*crawl|crunch|ab\s*circuit|core)\b', text))
        is_combat = (not is_native_strength) and (not expanded_moves) and bool(re.search(r'\b(?:body\s*combat|bodycombat|les\s*mills|muay\s*thai|kickbox|kickboxing|shadow\s*box|combat|boxing|martial|mma|karate|taekwondo)\b', text))
        is_kettlebell = bool(re.search(r'\b(?:kettlebell|kettlebells|kb)\b', text))
        is_press = is_h_press or is_v_press or is_triceps

        # 1. Muscles Worked (strictly derived from detected movements; deduplicated preserving order)
        muscles = []
        if is_v_press:
            muscles.extend(["Anterior & Lateral Deltoids", "Triceps Brachii", "Serratus Anterior & Rotator Cuff"])
        if is_h_press:
            muscles.extend(["Pectoralis Major/Minor", "Anterior Deltoids", "Triceps Brachii"])
        if is_triceps and not (is_v_press or is_h_press):
            muscles.append("Triceps Brachii")
        if is_pull:
            muscles.extend(["Latissimus Dorsi", "Rhomboids & Mid/Lower Trapezius", "Posterior Deltoids", "Forearm & Grip Flexors"])
        if is_biceps:
            muscles.append("Biceps Brachii")
        if is_deadlift:
            muscles.extend(["Gluteus Maximus", "Biceps Femoris & Semitendinosus (Hamstrings)", "Erector Spinae"])
        if is_squat:
            muscles.extend(["Quadriceps (Vastus Medialis/Lateralis)", "Gluteus Maximus", "Adductors"])
        if is_jump:
            muscles.extend(["Calves & Achilles Tendon Complex (Gastrocnemius/Soleus)", "Quadriceps (Vastus Medialis/Lateralis)", "Hip Flexors (Iliopsoas)"])
        if is_combat:
            muscles.extend(["Anterior Deltoids & Serratus Anterior (Boxer Guard)", "Internal/External Obliques (Rotational Core)", "Hip Flexors & Calves"])
        if is_walk or is_ruck:
            muscles.extend(["Soleus & Gastrocnemius", "Gluteus Medius", "Postural Spinal Erectors", "Foot Arch Intrinsic Muscles"])
        if is_core:
            muscles.append("Core Stabilizers & Obliques")
        if is_kettlebell and not muscles:
            muscles.extend(["Gluteal Complex", "Biceps Femoris & Semitendinosus", "Core Stabilizers", "Forearm & Grip Flexors"])
        if not muscles:
            muscles = ["Cardiovascular Myocardium", "Slow-Twitch Oxidative Fibers", "Core Stabilizers", "Lower Extremity Postural Chain"]
        unique_muscles = list(dict.fromkeys(muscles))

        # 2. Biomechanics
        if is_combat:
            biomechanics = ("High-velocity martial arts striking with rapid kinetic-chain force transfer from rear-foot pivot "
                            "through pelvic rotation to anterior deltoid/serratus punch extension and hip-flexor kick chambers. "
                            "Drives VO2 stroke volume and lactate clearance with zero axial spinal compression.")
        elif expanded_moves:
            biomechanics = (f"Continuous loaded work across {expanded_moves}. "
                            f"Combines targeted mechanical tension, myofibrillar hypertrophy stimulus, and kinetic-chain stability.")
        elif is_native_strength or is_squat or is_deadlift or is_press or is_pull:
            biomechanics = ("Multi-joint mechanical tension and neuromuscular force production across loaded barbell/resistance patterns. "
                            "Stimulates myofibrillar hypertrophy, bone mineral density, and kinetic-chain stability.")
        elif is_jump:
            if w is not None:
                min_force = round(w * 3.5, 1)
                max_force = round(w * 4.5, 1)
                load_phrase = f" (~{min_force}–{max_force}kg per landing at {w:g}kg bodyweight)"
            else:
                load_phrase = ""
            biomechanics = (f"High-frequency plyometric impacts generating peak eccentric ground reaction forces of "
                            f"3.5–4.5× bodyweight{load_phrase}. "
                            f"Drives Achilles tendon stiffness, elastic energy storage, and stretch-shortening cycle (SSC) reactive strength.")
        elif is_ruck:
            biomechanics = ("Loaded axial locomotion challenging posterior chain tensile capacity and lumbar stability. "
                            "Strengthens spinal erector endurance, pelvic stabilizer recruitment, and knee joint integrity under load.")
        elif is_walk:
            impact_phrase = f", ~{round(w * 1.2, 1)}kg per stride" if w is not None else " per stride"
            biomechanics = (f"Low-impact cyclical ground force absorption (~1.2× bodyweight{impact_phrase}). "
                            f"Promotes synovial fluid circulation in knee/hip joints, venous blood pooling return, and axial lumbar decompression.")
        elif is_run:
            impact_phrase = f" (~{round(w * 2.5, 1)}kg/stride)" if w is not None else " per stride"
            biomechanics = (f"Dynamic unilateral flight-and-impact cycles absorbing 2.5–3.0× bodyweight{impact_phrase}. "
                            f"Demands sagittal plane pelvic control, gluteus medius stabilization, and reactive Achilles elastic recoil.")
        else:
            biomechanics = ("Controlled functional biomechanics maintaining joint alignment, intra-abdominal pressure, "
                            "and smooth kinetic chain force transfer without pathological joint shear.")

        # 3. Cardio & Energy Systems
        avg_hr_val = int(round(float(avg_hr))) if avg_hr is not None else 0
        max_hr_val = int(round(float(max_hr))) if max_hr is not None else 0
        if max_hr_val > 0:
            peak_pct = round((max_hr_val / 190.0) * 100)
            hr_line = f"Average HR {avg_hr_val} bpm with peak spike at {max_hr_val} bpm ({peak_pct}% estimated HRmax)."
        else:
            hr_line = f"Average HR {avg_hr_val} bpm."
        cardio = (f"{hr_line} "
                  f"Aerobic TE {float(aerobic_te or 0.0):.1f} + Anaerobic TE {float(anaerobic_te or 0.0):.1f} stimulates mitochondrial capillary density, "
                  f"lactate clearance shuttling, and myocardial stroke volume expansion.")

        # 4. Metabolic Runway Expansion
        metabolic = (f"{int(round(float(calories or 0)))} kcal active expenditure dynamically expands today's caloric runway "
                     f"while protecting your 350 kcal deficit towards 15.0% body fat. "
                     f"Elevates excess post-exercise oxygen consumption (EPOC) for 4–8 hours post-session.")

        # 5. Autoregulation & Next Session Prescriptions
        if is_jump and not (is_press or is_pull):
            autoregulation = ("High eccentric loading on patellar tendons and gastrocnemius complex. "
                              "Recommendation: Pair next session with horizontal push/pull (bench/dips/rows) "
                              "and allow knee extensors 24–48 hours before heavy axial barbell squats.")
        elif is_walk:
            autoregulation = ("Zero systemic CNS recovery debt. Stimulates parasympathetic tone and metabolic waste flush, "
                              "priming neuromuscular pathways for high-output barbell lifting.")
        elif is_squat or is_deadlift or is_press or is_pull:
            loaded_parts = []
            if is_v_press or is_h_press:
                loaded_parts.append("upper push/overhead")
            if is_pull:
                loaded_parts.append("upper pull")
            if is_squat or is_deadlift:
                loaded_parts.append("lower body/hinge")
            loaded_phrase = ", ".join(loaded_parts) if loaded_parts else "loaded movement patterns"
            autoregulation = (f"Direct mechanical loading across {loaded_phrase}. "
                              f"Allow 24–48h before heavily reloading the same patterns and hydrate with electrolytes.")
        else:
            autoregulation = ("Optimal cardiovascular and neuromuscular stimulus. Systemic fatigue remains manageable; "
                              "cleared for scheduled training.")

        return {
            "muscles_worked": ", ".join(unique_muscles[:8]),
            "biomechanics": biomechanics,
            "cardio": cardio,
            "metabolic": metabolic,
            "autoregulation": autoregulation,
        }

    def analyze_workout(self, text, telemetry=None, athlete=None):
        telemetry = telemetry or {}
        weight_kg = self._valid_weight(athlete.get("weight_kg") if isinstance(athlete, dict) else None)
        return self.generate_benefits(
            activity_name="",
            sub_title=text or "",
            duration_min=float(telemetry["duration_min"] if telemetry.get("duration_min") is not None else 25),
            calories=float(telemetry["calories"] if telemetry.get("calories") is not None else 300),
            avg_hr=float(telemetry["avg_hr"] if telemetry.get("avg_hr") is not None else 130),
            max_hr=float(telemetry["max_hr"] if telemetry.get("max_hr") is not None else 160),
            aerobic_te=float(telemetry["aerobic_te"] if telemetry.get("aerobic_te") is not None else 2.5),
            anaerobic_te=float(telemetry["anaerobic_te"] if telemetry.get("anaerobic_te") is not None else 1.3),
            weight_kg=weight_kg,
        )
