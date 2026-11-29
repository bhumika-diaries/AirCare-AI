import { GoogleGenAI, Type } from '@google/genai';
import type {
  AirQualityResponse,
  IndoorGuideAIResponse,
  OverviewRecommendationCard,
  RoutineActivityItem,
  UserProfile,
} from '../src/types/aircare.ts';

const GEMINI_MODEL = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim().length === 0 || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add your key in Settings > Secrets to enable AI features.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function summarizeAirQualityForPrompt(aq: AirQualityResponse | null | undefined): string {
  if (!aq || aq.providerId === 'unavailable') {
    return 'LIVE AIR QUALITY DATA: Unavailable. Do NOT invent or assume any AQI or PM2.5 reading. State honestly that live data is unavailable and provide prudent, adaptable guidance.';
  }
  const p = aq.pollutants;
  const parts = [
    `Location: ${aq.location.name}${aq.location.country ? `, ${aq.location.country}` : ''}`,
    `Provider: ${aq.providerName}`,
    aq.stationName ? `Station/Grid: ${aq.stationName}` : null,
    `Freshness: ${aq.dataFreshness} (Last updated: ${aq.lastUpdated ?? 'unknown'})`,
    aq.aqi.value !== null
      ? `AQI: ${aq.aqi.value} (${aq.aqi.scaleLabel ?? 'Scale unspecified'})`
      : 'AQI: Not reported by provider (raw concentrations only)',
    `PM2.5: ${p.pm25.value !== null ? `${p.pm25.value} ${p.pm25.unit}` : 'Unavailable'}`,
    `PM10: ${p.pm10.value !== null ? `${p.pm10.value} ${p.pm10.unit}` : 'Unavailable'}`,
    `NO2: ${p.no2.value !== null ? `${p.no2.value} ${p.no2.unit}` : 'Unavailable'}`,
    `O3: ${p.o3.value !== null ? `${p.o3.value} ${p.o3.unit}` : 'Unavailable'}`,
    `CO: ${p.co.value !== null ? `${p.co.value} ${p.co.unit}` : 'Unavailable'}`,
    `SO2: ${p.so2.value !== null ? `${p.so2.value} ${p.so2.unit}` : 'Unavailable'}`,
    aq.weather.available
      ? `Weather (${aq.weather.provider}): ${aq.weather.temperatureC ?? '?'}°C, Humidity ${aq.weather.humidityPercent ?? '?'}%, Wind ${aq.weather.windSpeedKmh ?? '?'} km/h`
      : 'Weather: Unavailable',
  ].filter(Boolean);
  return parts.join('\n');
}

function summarizeProfileForPrompt(profile: Partial<UserProfile> | null | undefined): string {
  if (!profile) return 'User profile: General household user (no detailed preferences set).';
  return [
    `City/Country: ${profile.city || 'Not specified'}, ${profile.country || 'Not specified'}`,
    `Lifestyle: ${profile.lifestyle || 'working_professional'}`,
    `Household size: ${profile.householdSize ?? 1}`,
    `Commute preference: ${profile.commutePreference || 'mixed'}`,
    profile.dailyTravelDistanceKm ? `Daily travel distance: ${profile.dailyTravelDistanceKm} km` : null,
    `Home type: ${profile.homeType || 'apartment'}`,
    profile.cookingFuel ? `Cooking fuel: ${profile.cookingFuel}` : null,
    profile.outdoorActivityPreference
      ? `Outdoor activity preference: ${profile.outdoorActivityPreference}`
      : null,
    profile.environmentalGoals?.length
      ? `Environmental goals: ${profile.environmentalGoals.join(', ')}`
      : null,
  ]
    .filter(Boolean)
    .join('\n');
}

const CORE_AIRCARE_AI_RULES = `
STRICT AIRCARE AI RULES (MANDATORY):
1. Use ONLY the actual environmental data provided in context. NEVER fabricate or guess live AQI, PM2.5, or weather readings.
2. If data is unavailable or stale, state that honestly and clearly.
3. Clearly distinguish measured facts, transparent estimates, and actionable suggestions.
4. NEVER present health guidance as a medical diagnosis or clinical treatment; use cautious, supportive language ("may help reduce exposure", "consider consulting a healthcare professional if you have respiratory symptoms").
5. Do NOT recommend expensive products unnecessarily; always include practical, low-cost or zero-cost options.
6. NEVER claim that ordinary houseplants are effective replacements for mechanical HEPA air filtration.
7. NEVER suggest ozone generators or ionizing ozone-producing devices as an air-cleaning solution.
8. During elevated or unsafe pollution (e.g., US AQI > 100, EAQI > 60, or PM2.5 > 35 µg/m³), NEVER recommend strenuous outdoor exercise; always suggest practical indoor alternatives.
9. Explain WHY each recommendation matters environmentally and personally.
`;

export async function generateDailyRoutineWithGemini(params: {
  profile: Partial<UserProfile>;
  airQuality: AirQualityResponse | null;
  workOrStudyHours?: string;
  householdNeeds?: string;
  date: string;
}): Promise<{ summary: string; schedule: RoutineActivityItem[] }> {
  const ai = getGeminiClient();

  const prompt = `
Create a personalized, low-emission daily routine for ${params.date}.

${summarizeAirQualityForPrompt(params.airQuality)}

USER PROFILE:
${summarizeProfileForPrompt(params.profile)}
Work/Study Hours: ${params.workOrStudyHours || '09:00 - 17:30'}
Specific Household Needs: ${params.householdNeeds || 'Standard daily errands, meal preparation, and home ventilation'}

Generate 6 to 8 structured schedule items spanning ALL FOUR periods: Morning, Afternoon, Evening, and Night.
For each item:
- Tailor it realistically to the user's lifestyle, commute, and the actual air quality data above.
- If air quality is poor/unhealthy, replace outdoor workouts with indoor alternatives and recommend closed-window/filtration windows.
- Only include quantitative CO2e or energy numbers in estimatedImpact if backed by a simple transparent assumption (otherwise say "Qualitative exposure reduction — no verified CO2e number").
`;

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: {
      systemInstruction: `You are AirCare AI, an environmental science and sustainable daily-living planner. ${CORE_AIRCARE_AI_RULES}`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: {
            type: Type.STRING,
            description: 'Concise 2-sentence overview of today’s pollution context and key routine strategy.',
          },
          schedule: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                period: {
                  type: Type.STRING,
                  description: 'Must be one of: Morning, Afternoon, Evening, Night',
                },
                timeWindow: { type: Type.STRING, description: 'e.g. 07:30 - 08:15' },
                activity: { type: Type.STRING },
                reason: { type: Type.STRING },
                airPollutionConsideration: { type: Type.STRING },
                environmentalBenefit: { type: Type.STRING },
                estimatedImpact: { type: Type.STRING },
                priority: {
                  type: Type.STRING,
                  description: 'Must be one of: High, Medium, Low',
                },
                indoorAlternative: { type: Type.STRING },
              },
              required: [
                'id',
                'period',
                'timeWindow',
                'activity',
                'reason',
                'airPollutionConsideration',
                'environmentalBenefit',
                'estimatedImpact',
                'priority',
              ],
            },
          },
        },
        required: ['summary', 'schedule'],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as { summary?: string; schedule?: RoutineActivityItem[] };

  const validPeriods = new Set(['Morning', 'Afternoon', 'Evening', 'Night']);
  const validPriorities = new Set(['High', 'Medium', 'Low']);

  const schedule: RoutineActivityItem[] = (parsed.schedule ?? []).slice(0, 12).map((item, idx) => ({
    id: `act_${idx + 1}_${Date.now().toString(36).slice(-4)}`,
    period: validPeriods.has(item.period) ? item.period : 'Morning',
    timeWindow: String(item.timeWindow || 'Flexible').slice(0, 40),
    activity: String(item.activity || 'Low-emission daily habit').slice(0, 180),
    reason: String(item.reason || '').slice(0, 320),
    airPollutionConsideration: String(item.airPollutionConsideration || '').slice(0, 320),
    environmentalBenefit: String(item.environmentalBenefit || '').slice(0, 280),
    estimatedImpact: String(item.estimatedImpact || 'Qualitative exposure & emissions benefit').slice(
      0,
      200
    ),
    priority: validPriorities.has(item.priority) ? item.priority : 'Medium',
    indoorAlternative: item.indoorAlternative ? String(item.indoorAlternative).slice(0, 220) : undefined,
  }));

  return {
    summary: String(
      parsed.summary || 'Personalized low-emission daily schedule based on current local conditions.'
    ).slice(0, 580),
    schedule,
  };
}

export async function generateOverviewRecommendationsWithGemini(params: {
  profile: Partial<UserProfile>;
  airQuality: AirQualityResponse | null;
}): Promise<OverviewRecommendationCard[]> {
  const ai = getGeminiClient();

  const prompt = `
Generate 4 practical, personalized environmental recommendations for today's overview dashboard.

${summarizeAirQualityForPrompt(params.airQuality)}

USER PROFILE:
${summarizeProfileForPrompt(params.profile)}

Each recommendation must clearly explain the rationale, a concrete action step, and why it benefits air quality or personal exposure.
`;

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: {
      systemInstruction: `You are AirCare AI generating concise daily overview cards. ${CORE_AIRCARE_AI_RULES}`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          recommendations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                title: { type: Type.STRING },
                category: { type: Type.STRING },
                rationale: { type: Type.STRING },
                actionStep: { type: Type.STRING },
                benefit: { type: Type.STRING },
                priority: { type: Type.STRING },
                basis: {
                  type: Type.STRING,
                  description: 'One of: Measured Data, Profile Estimate, General Guidance',
                },
              },
              required: ['id', 'title', 'category', 'rationale', 'actionStep', 'benefit', 'priority', 'basis'],
            },
          },
        },
        required: ['recommendations'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    recommendations?: OverviewRecommendationCard[];
  };

  const validPriorities = new Set(['High', 'Medium', 'Low']);
  const validBasis = new Set(['Measured Data', 'Profile Estimate', 'General Guidance']);

  return (parsed.recommendations ?? []).slice(0, 5).map((r, i) => ({
    id: `ov_${i + 1}`,
    title: String(r.title || 'Cleaner Daily Action').slice(0, 120),
    category: String(r.category || 'Daily Air Care').slice(0, 48),
    rationale: String(r.rationale || '').slice(0, 260),
    actionStep: String(r.actionStep || '').slice(0, 260),
    benefit: String(r.benefit || '').slice(0, 240),
    priority: validPriorities.has(r.priority) ? r.priority : 'Medium',
    basis: validBasis.has(r.basis) ? r.basis : 'General Guidance',
  }));
}

export async function generateIndoorGuideWithGemini(params: {
  profile: Partial<UserProfile>;
  airQuality: AirQualityResponse | null;
  roomAreaSqm?: number;
  hasAirPurifier?: boolean;
  hasKitchenExhaust?: boolean;
  budgetFocus?: boolean;
}): Promise<IndoorGuideAIResponse> {
  const ai = getGeminiClient();

  const prompt = `
Generate a personalized Indoor Air Quality Action Plan covering ALL FIVE required categories:
1. ventilation
2. dust_management
3. cooking_pollution
4. air_filtration
5. household_habits

${summarizeAirQualityForPrompt(params.airQuality)}

HOUSEHOLD CONTEXT:
${summarizeProfileForPrompt(params.profile)}
Primary room area: ${params.roomAreaSqm ?? 22} square meters
Has HEPA air purifier: ${params.hasAirPurifier ? 'Yes' : 'No'}
Has ducted/vented kitchen exhaust: ${params.hasKitchenExhaust ? 'Yes' : 'No'}
Budget-conscious priority: ${params.budgetFocus ? 'Yes (emphasize zero-cost and low-cost effective measures)' : 'Balanced'}

Requirements:
- Provide 1 to 2 actionable items for EACH of the 5 categories (5 to 8 total recommendations).
- Include accurate CADR sizing guidance for a ${params.roomAreaSqm ?? 22} m² room (approx 2.4–2.7 m ceiling height, targeting 4–5 air changes per hour).
- Explicitly include low-cost options (e.g., damp mopping, door draft sealing, Corsi-Rosenthal box MERV-13 DIY option if appropriate).
- NEVER claim houseplants replace proper filtration.
- NEVER recommend ozone generators.
`;

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: {
      systemInstruction: `You are an indoor environmental quality engineer for AirCare AI. ${CORE_AIRCARE_AI_RULES}`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          outdoorContextNote: { type: Type.STRING },
          cadrGuidance: { type: Type.STRING },
          recommendations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                category: {
                  type: Type.STRING,
                  description:
                    'One of: ventilation, dust_management, cooking_pollution, air_filtration, household_habits',
                },
                title: { type: Type.STRING },
                guidance: { type: Type.STRING },
                whyItMatters: { type: Type.STRING },
                budgetTip: { type: Type.STRING },
                cautionNote: { type: Type.STRING },
              },
              required: ['id', 'category', 'title', 'guidance', 'whyItMatters', 'budgetTip'],
            },
          },
          safetyReminders: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['summary', 'outdoorContextNote', 'cadrGuidance', 'recommendations', 'safetyReminders'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<IndoorGuideAIResponse>;
  const validCategories = new Set([
    'ventilation',
    'dust_management',
    'cooking_pollution',
    'air_filtration',
    'household_habits',
  ]);

  return {
    summary: String(parsed.summary || 'Personalized home air quality strategy.'),
    outdoorContextNote: String(
      parsed.outdoorContextNote || 'Adjust window ventilation according to live outdoor PM2.5 readings.'
    ),
    cadrGuidance: String(
      parsed.cadrGuidance || 'Match purifier CADR to room volume to achieve 4–5 air changes per hour.'
    ),
    recommendations: (parsed.recommendations ?? []).slice(0, 10).map((item, idx) => ({
      id: `ind_${idx + 1}`,
      category: validCategories.has(item.category) ? item.category : 'household_habits',
      title: String(item.title || 'Indoor Air Step'),
      guidance: String(item.guidance || ''),
      whyItMatters: String(item.whyItMatters || ''),
      budgetTip: String(item.budgetTip || ''),
      cautionNote: item.cautionNote ? String(item.cautionNote) : undefined,
    })),
    safetyReminders: (parsed.safetyReminders ?? [
      'Avoid ozone generators, which produce lung-irritating ozone gas indoors.',
      'Ordinary houseplants do not remove PM2.5 fast enough to replace mechanical HEPA filtration.',
    ]).slice(0, 5),
  };
}

export async function chatWithAirCareGemini(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  language: string;
  profile: Partial<UserProfile> | null;
  airQuality: AirQualityResponse | null;
}): Promise<{ reply: string; model: string }> {
  const ai = getGeminiClient();

  const systemInstruction = `
You are AirCare Assistant, a knowledgeable, warm, grounded environmental and urban air-quality assistant built into AirCare AI ("Breathe Better. Live Smarter.").

RESPONSE LANGUAGE: Respond naturally in ${params.language || 'English'} (or match the language of the user's message if they write in another language such as Hindi, Spanish, French, Arabic, Mandarin, or Japanese).

CURRENT ENVIRONMENTAL CONTEXT:
${summarizeAirQualityForPrompt(params.airQuality)}

USER PROFILE CONTEXT:
${summarizeProfileForPrompt(params.profile)}

${CORE_AIRCARE_AI_RULES}

Formatting:
- Use clear, readable prose and concise bullet points when helpful.
- Keep responses practical, respectful of budget constraints, and easy for families and students to apply today.
- Clearly label what is based on measured data vs. general estimate/advice.
`;

  const contents = [
    ...params.history.slice(-10).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content.slice(0, 4000) }],
    })),
    {
      role: 'user',
      parts: [{ text: params.message.slice(0, 4000) }],
    },
  ];

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents,
    config: {
      systemInstruction,
    },
  });

  const reply = (response.text ?? '').trim();
  if (!reply) {
    throw new Error('AirCare Assistant returned an empty response. Please try again.');
  }

  return { reply, model: GEMINI_MODEL };
}
