// Fysikmodellen (spec §5, physics-plan.md): en riktig helikopter där ergen är gasreglaget.
// Kedjan är drag → gasreglaget → motorn → rotorn → lyftkraft mot tyngd. Allt utom växeln
// kommer ur fysiken eller ur helikopterns datablad (helicopters.js). Ren logik: ingen tid,
// DOM eller datakälla.
//
//   σ(h)    = standardatmosfären (ISA)        luftens täthet relativt havsnivån
//   P_mot   = P · σ                           motorn andas luften och tappar effekt med tätheten
//   k(h)    = 1 / (1 − (R / 4z)²)             markeffekten (Cheeseman–Bennett), z = h + navhöjden
//   n       = √(E / E0)                       rotorvarv relativt hovringsvarvet vid havsnivån
//   T / Mg  = k · σ · n² / w                  lyftkraft relativt tyngden, w = massa relativt tom helikopter
//   dE/dt   = P_mot − P0·σ·n³ − T·v           motor − luftförlust − arbete på helikoptern
//   dv/dt   = g · (T / Mg − 1)                g = 9,81 m/s²
//   dh/dt   = v
//
// P0 = växeln · kroppsvikten: effekten på ergen som håller den tomma helikoptern svävande vid
// havsnivån, högt över marken. Tyngden är Mg = P0 / G, där G är helikopterns hovringseffekt per
// newton (m/s) enligt databladet. E är rotorbladens rörelseenergi, E0 = 1,5 · rotorTauS · P0, så
// varvet följer motorn med tidskonstanten rotorTauS vid havsnivån.
//
// Det som följer: hovring på höjden h kräver P0 · w^1,5 · (σ · k)^−1,5 på ergen. Nära marken
// räcker mindre, eftersom luften under rotorn inte kommer undan. Högre upp krävs mer, både för
// att rotorn får tunnare luft att ta spjärn mot och för att motorn får mindre luft att andas.
// När helikoptern sjunker driver fallet rotorn: autorotation.
// Allt räknas relativt spelarens P0, så alla flyger samma helikopter skalad efter sin egen vikt.

export const GRAVITY = 9.81; // m/s²

const SUBSTEP_S = 0.01; // s: inre tidssteg, rotorn blir snabb vid stor effekt
const MIN_HOP_M = 0.1; // m: ett lägre skutt efter en sättning räknas inte som en ny sättning
const MAX_GROUND_EFFECT = 0.5; // (R / 4z)² högst så här, så att formeln aldrig delar med noll

// Standardatmosfären (ISA): troposfären till 11 km, sedan konstant temperatur.
const TROPOPAUSE_M = 11000;
const ISA_LAPSE_M = 44330.8; // m: T0 / temperaturfallet
const ISA_EXPONENT = 4.2559; // g / (R · temperaturfallet) − 1
const SIGMA_TROPOPAUSE = (1 - TROPOPAUSE_M / ISA_LAPSE_M) ** ISA_EXPONENT;
const STRATOSPHERE_SCALE_M = 6341.6; // m: R · T / g vid −56,5 °C

/** Luftens täthet relativt havsnivån enligt standardatmosfären. */
export function airDensity(h) {
  const z = Math.max(0, h);
  if (z <= TROPOPAUSE_M) return (1 - z / ISA_LAPSE_M) ** ISA_EXPONENT;
  return SIGMA_TROPOPAUSE * Math.exp(-(z - TROPOPAUSE_M) / STRATOSPHERE_SCALE_M);
}

/** Höjden där luften har tätheten σ (relativt havsnivån), omvänd airDensity. */
export function densityHeight(sigma) {
  if (sigma >= 1) return 0;
  if (sigma >= SIGMA_TROPOPAUSE) return ISA_LAPSE_M * (1 - sigma ** (1 / ISA_EXPONENT));
  return TROPOPAUSE_M - STRATOSPHERE_SCALE_M * Math.log(sigma / SIGMA_TROPOPAUSE);
}

/**
 * Hovringseffekten på höjden h relativt havsnivån, högt över marken: (σ)^−1,5.
 * Rotorn kräver σ^−0,5 och motorn tappar σ.
 */
export const hoverFactor = (h) => airDensity(h) ** -1.5;

/** Taket för en effekt relativt P0: höjden där hovringen kräver just den effekten (0 om den inte räcker). */
export function ceilingFor(ratio) {
  return ratio > 1 ? densityHeight(ratio ** (-2 / 3)) : 0;
}

export class Flight {
  /**
   * @param {object} cfg       konfiguration med helikopterns datablad ovanpå (helicopterConfig):
   *                           liftWkg, G, rotorTauS, rotorR, hubH, massKg, ceiling, dt
   * @param {number} bodyMass  kg
   */
  constructor(cfg, bodyMass) {
    this.cfg = cfg;
    this.bodyMass = bodyMass;
    this.rotorP0 = cfg.liftWkg * bodyMass; // helikopterns storlek: hovringseffekten utan last
    this.load = 0; // kg last ombord, t.ex. sandsäcken eller patienten
    this.reset();
  }

  /**
   * Last ombord i kg, mot helikopterns riktiga vikt. Rotorn är densamma, så helikoptern
   * sjunker tills varvet har hunnit upp.
   */
  setLoad(kg) {
    this.load = kg;
  }

  reset() {
    this.t = 0; // s sedan start
    this.h = 0; // m
    this.v = 0; // m/s, stig- (+) eller sjunkhastighet (−)
    this.E = 0; // J, rotorbladens rörelseenergi: rotorn står still vid start
    this.hMax = 0;
    this.tHMax = 0;
    this.hasFlown = false; // har varit i luften under passet
    this.power = 0; // senaste motoreffekten
    this.touchdown = null; // senaste sättningen: { t, speed } (m/s, positiv nedåt)
    this.hopH = 0; // m, högsta höjden sedan senaste sättningen
  }

  /** Massan relativt den tomma helikoptern. */
  get massRatio() {
    return (this.cfg.massKg + this.load) / this.cfg.massKg;
  }

  /** Effekten på ergen som håller helikoptern med last svävande vid havsnivån, högt över marken. */
  get P0() {
    return this.rotorP0 * this.massRatio ** 1.5;
  }

  /** Rotorbladens rörelseenergi vid hovringsvarv vid havsnivån (J). */
  get rotorEnergyAtHover() {
    return 1.5 * this.cfg.rotorTauS * this.rotorP0;
  }

  /** Luftens täthet relativt havsnivån. */
  airDensity(h = this.h) {
    return airDensity(h);
  }

  /** Markeffekten: hur mycket mer rotorn lyfter vid samma effekt nära marken (1 = ingen). */
  groundEffect(h = this.h) {
    const { rotorR = 0, hubH = 0 } = this.cfg;
    if (!rotorR) return 1;
    const z = Math.max(0, h) + hubH;
    return 1 / (1 - Math.min(MAX_GROUND_EFFECT, (rotorR / (4 * z)) ** 2));
  }

  /** Rotorvarvet relativt hovringsvarvet vid havsnivån utan last. */
  get rotorSpeed() {
    return Math.sqrt(this.E / this.rotorEnergyAtHover);
  }

  /** Lyftkraften relativt tyngden: 1 håller farten, över 1 accelererar uppåt. */
  get thrustRatio() {
    return (this.groundEffect() * this.airDensity() * this.rotorSpeed ** 2) / this.massRatio;
  }

  /** Effekt på ergen som krävs för att hålla höjden h. */
  requiredPower(h = this.h) {
    return this.P0 * (this.airDensity(h) * this.groundEffect(h)) ** -1.5;
  }

  /** Lyftmätaren (spec §8): effekten mot det som krävs här, 1 håller höjden. */
  liftRatio(power = this.power) {
    return power / this.requiredPower();
  }

  get onGround() {
    return this.h <= 0;
  }

  /**
   * Stadig stigfart vid effekten: dit farten går när rotorn och farten har hunnit ställa in sig.
   * Överskottet går till lägesenergi, men motorn ger bara σ av ergens effekt.
   */
  targetSpeed(power = this.power, h = this.h) {
    return (this.cfg.G * this.airDensity(h) * (power - this.requiredPower(h))) / (this.massRatio * this.rotorP0);
  }

  /** Effekten på ergen som ger den stadiga stigfarten v (m/s) på höjden h, omvänd targetSpeed. */
  powerForSpeed(v, h = this.h) {
    return this.requiredPower(h) + (v * this.massRatio * this.rotorP0) / (this.cfg.G * this.airDensity(h));
  }

  /**
   * Ett tidssteg (dt) med effekten `power` (W) på ergen. Valfritt `cfg.ceiling` (m, 0 = av):
   * helikopterns tak, där den inte stiger mer.
   */
  step(power) {
    const { dt } = this.cfg;
    this.power = power;
    const n = Math.max(1, Math.ceil(dt / SUBSTEP_S - 1e-9));
    const t0 = this.t;
    for (let i = 1; i <= n; i++) this.#advance(power, dt / n, i === n ? t0 + dt : t0 + (dt * i) / n);
  }

  /** Explicit Euler över ett inre tidssteg, fram till tiden t. */
  #advance(power, dt, t) {
    const { G, ceiling = 0 } = this.cfg;
    const sigma = this.airDensity();
    const n = this.rotorSpeed;
    const lift = this.groundEffect() * sigma * n * n; // lyftkraften i enheter av den tomma helikopterns tyngd
    // Rotorn: motorn in, luftförlusten och arbetet på helikoptern ut. Vid sjunk är arbetet negativt och driver rotorn.
    const work = (this.rotorP0 / G) * lift * this.v;
    this.E = Math.max(0, this.E + (power * sigma - this.rotorP0 * sigma * n ** 3 - work) * dt);

    let v = this.v + GRAVITY * (lift / this.massRatio - 1) * dt;
    if (this.h <= 0 && v < 0) v = 0; // markvillkor
    if (ceiling > 0 && this.h >= ceiling && v > 0) v = 0; // taket

    const wasAirborne = this.h > 0;
    this.v = v;
    this.h = Math.max(0, this.h + v * dt);
    if (ceiling > 0 && v > 0) this.h = Math.min(this.h, ceiling);
    this.t = t;
    if (wasAirborne && this.h <= 0) {
      // Vid en mjuk sättning är lyftkraften nästan lika stor som tyngden, så helikoptern kan skutta
      // en bråkdel av en millimeter. Då gäller den första sättningen.
      if (this.hopH >= MIN_HOP_M) this.touchdown = { t: this.t, speed: -v };
      this.hopH = 0;
      this.v = 0; // marken tar upp farten
    }
    this.hopH = Math.max(this.hopH, this.h);
    if (this.h > 0) this.hasFlown = true;
    if (this.h > this.hMax) {
      this.hMax = this.h;
      this.tHMax = this.t;
    }
  }

  /** Ställer helikoptern i hovring på höjden h med rotorn på hovringsvarv, t.ex. i tester och simuleringar. */
  hoverAt(h) {
    this.h = h;
    this.v = 0;
    this.E = (this.rotorEnergyAtHover * this.massRatio) / (this.airDensity(h) * this.groundEffect(h));
    this.hopH = Math.max(this.hopH, h);
    if (h > 0) this.hasFlown = true;
  }

  /** Oberoende kopia, t.ex. för att simulera landningen utan att röra passet. */
  clone() {
    return Object.assign(new Flight(this.cfg, this.bodyMass), this);
  }
}

/**
 * Höjden efter t sekunder med konstant effekt från marken, i gränsen där rotorn och farten
 * ställer in sig direkt (stadig stigning, utan markeffekt): dh/dt = G · σ · (P − P_req(h)) / P0.
 * Längre insatser hamnar nära den. Räknas i steg om en halv sekund.
 * @param {{G:number}} heli  helikoptern (G)
 * @param {number} ratio     effekten relativt P0
 */
export function steadyHeight(heli, ratio, t) {
  const STEP = 0.5;
  let h = 0;
  for (let s = 0; s < t - 1e-9; s += STEP) {
    const v = heli.G * airDensity(h) * (ratio - hoverFactor(h));
    if (v <= 0) break;
    h += v * Math.min(STEP, t - s);
  }
  return h;
}
