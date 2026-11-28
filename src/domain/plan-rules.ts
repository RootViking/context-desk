/**
 * Plan 10% numbers, each tied to the note it comes from in Sadiel's vault
 * (`/workspace/trading/Option Millionaire`, mirrored from his Obsidian notes).
 * Anything the notes do not state lives in `PLAN10_SETTINGS` instead and is labeled
 * as his own editable setting, never as an Academy number.
 */

export type RuleSource = { file: string; quote: string };

export const PLAN10_RULES = {
  /** "10% de rentabilidad: busca 10% verificando el precio de compra de tu contrato." */
  targetPct: 10,
  /** "$50 × 1.10 = $55. Agrega $2 para cubrir la comisión del broker y coloca orden límite de venta en $0.57." */
  commissionDollars: 2,
  /** "Respetar siempre el 10% de la cuenta para inversión de opciones." */
  maxPremiumPctOfNetLiq: 10,
  /** "NUNCA DEBO COMPRAR UN CONTRATO CUANDO HAY UNA DIFERENCIA DEL BID AND ASK PRICE DE 10%" */
  maxSpreadPct: 10,
  /** "identifica el movimiento que dará el 10% en los primeros 15 minutos del mercado." */
  entryWindowMinutes: 15,
  /** "Una operación diaria: una sola operación al día." */
  tradesPerDay: 1,
  /** "1 contrato = 100 acciones del activo." */
  contractMultiplier: 100,
} as const;

export const PLAN10_SOURCES: Record<keyof typeof PLAN10_RULES, RuleSource> = {
  targetPct: { file: "05 - Gestion y Planes/Planes de Inversion.md", quote: "PLAN 10% · 10% de rentabilidad" },
  commissionDollars: {
    file: "05 - Gestion y Planes/Planes de Inversion.md; 07 - Herramientas/Pre-Trade Checklist.html",
    quote: "Agrega $2 para cubrir la comisión del broker · “Comisión buffer ($)” default 2",
  },
  maxPremiumPctOfNetLiq: {
    file: "05 - Gestion y Planes/Reglas que Respeto y Sigo.md; 05 - Gestion y Planes/Planes de Inversion.md",
    quote: "Respetar siempre el 10% de la cuenta · Invertir solo el 10% del total de la cuenta",
  },
  maxSpreadPct: {
    file: "What are options?/Options.md; 07 - Herramientas/Pre-Trade Checklist.html",
    quote: "Nunca comprar con diferencia Bid/Ask de 10% o más",
  },
  entryWindowMinutes: { file: "05 - Gestion y Planes/Planes de Inversion.md", quote: "en los primeros 15 minutos del mercado" },
  tradesPerDay: { file: "05 - Gestion y Planes/Planes de Inversion.md", quote: "Una operación diaria" },
  contractMultiplier: { file: "What are options?/Options.md", quote: "1 contrato = 100 acciones" },
};

/**
 * Numbers the notes do NOT give. The notes only say "Si detectas una entrada equivocada, asume la pérdida"
 * and "No permitas que tus trades se vayan a cero" (Planes de Inversion.md, GESTIÓN DE RIESGO) with no
 * percentage. These defaults are Sadiel's own plan settings, editable, and labeled that way in the UI.
 */
export const PLAN10_SETTINGS = {
  /** Planned cut levels as a percent drop in the contract price. His setting, not from the notes. */
  cutPcts: [10, 15] as readonly number[],
} as const;

export type LimitTargetInput = {
  /** Option price per share, as quoted (e.g. 0.50). */
  debit: number;
  contracts: number;
  multiplier?: number;
  targetPct?: number;
  /** Dollars added once to the whole order's target, as in the notes' single-contract example. */
  commission?: number;
};

export type LimitTarget = {
  costTotal: number;
  targetTotal: number;
  targetWithCommission: number;
  /** Exact per-share price before rounding. */
  perShareExact: number;
  /** Per-share LIMIT sell price, rounded up to the next cent so the commission stays covered. */
  limitPrice: number;
  expression: string;
};

function money(value: number): string {
  return `$${value.toFixed(2)}`;
}

/** Round up to the cent; the small epsilon keeps 0.57000000001 from becoming 0.58. */
export function ceilCent(value: number): number {
  return Math.ceil(value * 100 - 1e-6) / 100;
}

/** Round down to the cent, for prices that must not overshoot (cut levels). */
export function floorCent(value: number): number {
  return Math.floor(value * 100 + 1e-6) / 100;
}

/**
 * LIMIT sell price for Plan 10%: (cost × 1.10 + commission) ÷ (100 × contracts).
 * Same formula as the course's Pre-Trade Checklist.html calculator:
 * $0.50 debit, 1 contract → $50 × 1.10 = $55 + $2 = $57 → LIMIT $0.57.
 */
export function limitSellTarget(input: LimitTargetInput): LimitTarget {
  const multiplier = input.multiplier ?? PLAN10_RULES.contractMultiplier;
  const targetPct = input.targetPct ?? PLAN10_RULES.targetPct;
  const commission = input.commission ?? PLAN10_RULES.commissionDollars;
  if (!(input.debit > 0) || !Number.isInteger(input.contracts) || input.contracts < 1 || !(multiplier > 0) || targetPct < 0 || commission < 0) {
    throw new Error("limitSellTarget needs a positive debit, whole contracts ≥ 1, and non-negative percent and commission.");
  }
  const shares = multiplier * input.contracts;
  const costTotal = input.debit * shares;
  const targetTotal = costTotal * (1 + targetPct / 100);
  const targetWithCommission = targetTotal + commission;
  const perShareExact = targetWithCommission / shares;
  const limitPrice = ceilCent(perShareExact);
  const expression =
    `${money(input.debit)} × ${shares} = ${money(costTotal)}; × ${(1 + targetPct / 100).toFixed(2)} = ${money(targetTotal)}; ` +
    `+ ${money(commission)} commission = ${money(targetWithCommission)}; ÷ ${shares} = LIMIT ${money(limitPrice)}` +
    (limitPrice !== Number(perShareExact.toFixed(6)) ? " (rounded up to the cent)" : "");
  return { costTotal, targetTotal, targetWithCommission, perShareExact, limitPrice, expression };
}
