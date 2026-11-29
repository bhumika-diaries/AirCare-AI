import type { ActivityType, ImpactCalculationResult } from '../types/aircare';

export interface EmissionFactorDefinition {
  activityType: ActivityType;
  label: string;
  unit: string;
  unitLabel: string;
  defaultQuantity: number;
  minVerifiedQuantity: number;
  maxQuantity: number;
  kgCO2ePerUnit: number;
  categoryGroup: 'transport' | 'energy' | 'waste';
  formulaDescription: string;
  assumptions: string;
  sourceReference: string;
}

/**
 * Transparent, conservative emission factors sourced from publicly published
 * government & international inventories. Estimates are clearly marked as
 * modeled approximations rather than instrument-measured offsets.
 */
export const EMISSION_FACTORS: Record<ActivityType, EmissionFactorDefinition> = {
  public_transport: {
    activityType: 'public_transport',
    label: 'Public Transportation Trip',
    unit: 'km',
    unitLabel: 'Distance traveled (km)',
    defaultQuantity: 10,
    minVerifiedQuantity: 0.5,
    maxQuantity: 1000,
    // Average petrol passenger car (~0.171 kg CO2e/km) minus urban bus/metro average (~0.068 kg CO2e/km)
    kgCO2ePerUnit: 0.103,
    categoryGroup: 'transport',
    formulaDescription: 'Distance (km) × (0.171 kg avg car − 0.068 kg avg public transit)',
    assumptions:
      'Assumes trip replaces a single-occupancy average petrol passenger car (171 g CO2e/km) with urban bus/rail average (68 g CO2e/km). Actual savings vary by transit occupancy and local fleet fuel.',
    sourceReference: 'UK DESNZ / DEFRA GHG Conversion Factors 2024 (Passenger Vehicles & Local Transit)',
  },
  shared_journey: {
    activityType: 'shared_journey',
    label: 'Shared Journey / Carpool',
    unit: 'km',
    unitLabel: 'Shared distance (km)',
    defaultQuantity: 12,
    minVerifiedQuantity: 0.5,
    maxQuantity: 1000,
    // Splitting a 0.171 kg/km car journey across 2 riders saves ~0.0855 kg/km per avoided solo trip
    kgCO2ePerUnit: 0.085,
    categoryGroup: 'transport',
    formulaDescription: 'Shared distance (km) × 0.085 kg CO2e/km avoided (2-occupant baseline)',
    assumptions:
      'Assumes 1 additional passenger consolidates a separate solo petrol car trip (50% of 0.171 kg CO2e/km). Does not include extra detour distance.',
    sourceReference: 'UK DESNZ / DEFRA GHG Conversion Factors 2024 & US EPA Passenger Vehicle Average',
  },
  combined_errands: {
    activityType: 'combined_errands',
    label: 'Combined Errands (Trip Chaining)',
    unit: 'km_avoided',
    unitLabel: 'Avoided driving distance (km)',
    defaultQuantity: 6,
    minVerifiedQuantity: 0.5,
    maxQuantity: 500,
    // Avoided cold-start + short-trip average car emissions (~0.171 kg/km conservative baseline)
    kgCO2ePerUnit: 0.171,
    categoryGroup: 'transport',
    formulaDescription: 'Avoided round-trip distance (km) × 0.171 kg CO2e/km',
    assumptions:
      'Uses conservative average passenger car tailpipe factor (171 g CO2e/km) for distance eliminated by consolidating multiple errands into one trip; excludes additional cold-start penalty.',
    sourceReference: 'UK DESNZ / DEFRA 2024 Average Passenger Car Factor',
  },
  reusable_products: {
    activityType: 'reusable_products',
    label: 'Reusable Products Instead of Disposables',
    unit: 'items',
    unitLabel: 'Single-use items replaced (count)',
    defaultQuantity: 3,
    minVerifiedQuantity: 1,
    maxQuantity: 200,
    // Conservative lifecycle difference per single-use bottle/cup/bag (~0.065 kg CO2e/item)
    kgCO2ePerUnit: 0.065,
    categoryGroup: 'waste',
    formulaDescription: 'Items avoided × 0.065 kg CO2e/item (conservative single-use packaging avg)',
    assumptions:
      'Conservative blend across single-use plastic bags, lined takeaway cups, and PET bottles (~40–85 g CO2e/item manufacturing + disposal), assuming reusable item is reused >= 30 times.',
    sourceReference: 'US EPA WARM v16 (Packaging & Containers) & UNEP Single-Use Plastics LCA Meta-Analysis',
  },
  energy_saving: {
    activityType: 'energy_saving',
    label: 'Household Energy-Saving Action',
    unit: 'kwh',
    unitLabel: 'Estimated electricity saved (kWh)',
    defaultQuantity: 2.5,
    minVerifiedQuantity: 0.2,
    maxQuantity: 500,
    // IEA global average electricity grid carbon intensity (~0.445 kg CO2e/kWh)
    kgCO2ePerUnit: 0.445,
    categoryGroup: 'energy',
    formulaDescription: 'Electricity saved (kWh) × 0.445 kg CO2e/kWh (global grid average)',
    assumptions:
      'Uses IEA global average grid emission intensity (445 g CO2e/kWh). Regions powered mainly by coal have higher factors (~0.70 kg/kWh), while hydro/renewable grids are lower (<0.15 kg/kWh).',
    sourceReference: 'IEA Emissions Factors 2024 (Global Average Electricity Generation)',
  },
  waste_reduction: {
    activityType: 'waste_reduction',
    label: 'Waste Reduction / Composting',
    unit: 'kg',
    unitLabel: 'Waste diverted or prevented (kg)',
    defaultQuantity: 1.5,
    minVerifiedQuantity: 0.2,
    maxQuantity: 500,
    // Conservative food/organic landfill methane avoidance (~0.58 kg CO2e/kg diverted)
    kgCO2ePerUnit: 0.58,
    categoryGroup: 'waste',
    formulaDescription: 'Waste diverted (kg) × 0.58 kg CO2e/kg (landfill methane avoidance estimate)',
    assumptions:
      'Conservative estimate for diverting mixed household organic/recyclable waste from unmanaged/standard landfill disposal. Exact methane savings depend on local landfill gas capture.',
    sourceReference: 'US EPA Waste Reduction Model (WARM v16) — Mixed Municipal & Organics Factors',
  },
};

export function calculateTransparentImpact(input: {
  activityType: ActivityType;
  quantity: number | null | undefined;
  description?: string;
}): ImpactCalculationResult {
  const def = EMISSION_FACTORS[input.activityType];
  if (!def) {
    throw new Error(`Unsupported activityType: ${String(input.activityType)}`);
  }

  const rawQty = typeof input.quantity === 'number' && Number.isFinite(input.quantity) ? input.quantity : 0;
  const clampedQty = Math.max(0, Math.min(def.maxQuantity, rawQty));

  // Do not count an action as verified emissions reduction without sufficient quantitative input
  const hasSufficientInput =
    clampedQty >= def.minVerifiedQuantity &&
    (!input.description || input.description.trim().length >= 3);

  const estimatedCO2eKg = hasSufficientInput
    ? Number((clampedQty * def.kgCO2ePerUnit).toFixed(3))
    : 0;

  return {
    activityType: def.activityType,
    quantity: clampedQty,
    unit: def.unit,
    estimatedCO2eKg,
    verified: hasSufficientInput,
    verificationNote: hasSufficientInput
      ? 'Estimated using documented factor with quantitative input provided.'
      : `Not counted toward verified CO2e savings: enter at least ${def.minVerifiedQuantity} ${def.unit} to compute a transparent estimate.`,
    formula: `${clampedQty} ${def.unit} × ${def.kgCO2ePerUnit} kg CO2e/${def.unit} = ${estimatedCO2eKg} kg CO2e`,
    assumptions: def.assumptions,
    sourceReference: def.sourceReference,
    categoryGroup: def.categoryGroup,
  };
}
