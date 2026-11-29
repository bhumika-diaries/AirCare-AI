import type { AqiScaleType } from '../types/aircare';

export interface AqiBandInfo {
  label: string;
  guidance: string;
  outdoorSafe: boolean;
  textColorClass: string;
  accentBgClass: string;
  borderClass: string;
  hex: string;
}

/**
 * Classifies an AQI score strictly according to its declared scale.
 * Never mixes US EPA AQI (0-500) and European AQI (0-100+).
 */
export function classifyAqi(value: number | null, scale: AqiScaleType | null): AqiBandInfo {
  if (value === null || !Number.isFinite(value) || !scale) {
    return {
      label: 'Unavailable',
      guidance: 'No verified AQI index is currently available for this station. Check individual pollutant readings or switch monitoring locations.',
      outdoorSafe: true,
      textColorClass: 'text-[#526058] dark:text-[#9BB0A5]',
      accentBgClass: 'bg-[#EEF1EC] dark:bg-[#1B2A24]',
      borderClass: 'border-[#D7DFD7] dark:border-[#2A3D35]',
      hex: '#6B7C73',
    };
  }

  if (scale === 'european_aqi') {
    if (value <= 20) {
      return {
        label: 'Good (EAQI)',
        guidance: 'Air quality is good for general outdoor activities and natural cross-ventilation.',
        outdoorSafe: true,
        textColorClass: 'text-[#174C3A] dark:text-[#A7C9AE]',
        accentBgClass: 'bg-[#E9F3EC] dark:bg-[#163127]',
        borderClass: 'border-[#B9D8C2] dark:border-[#245140]',
        hex: '#174C3A',
      };
    }
    if (value <= 40) {
      return {
        label: 'Fair (EAQI)',
        guidance: 'Air quality is fair. Standard outdoor activities are generally comfortable.',
        outdoorSafe: true,
        textColorClass: 'text-[#2D6A4F] dark:text-[#B7D8BE]',
        accentBgClass: 'bg-[#EFF6EE] dark:bg-[#1A3329]',
        borderClass: 'border-[#C4DEC8] dark:border-[#2A5342]',
        hex: '#2D6A4F',
      };
    }
    if (value <= 60) {
      return {
        label: 'Moderate (EAQI)',
        guidance: 'Consider shorter vigorous outdoor sessions if you are sensitive to particulate matter or ozone.',
        outdoorSafe: true,
        textColorClass: 'text-[#925408] dark:text-[#F4C97A]',
        accentBgClass: 'bg-[#FCF5E6] dark:bg-[#332714]',
        borderClass: 'border-[#EAD3A0] dark:border-[#5C441D]',
        hex: '#B76E10',
      };
    }
    if (value <= 80) {
      return {
        label: 'Poor (EAQI)',
        guidance: 'Limit prolonged strenuous outdoor exertion, keep windows closed during traffic peaks, and run indoor filtration if available.',
        outdoorSafe: false,
        textColorClass: 'text-[#A63A14] dark:text-[#F5A07D]',
        accentBgClass: 'bg-[#FDF0EA] dark:bg-[#361D15]',
        borderClass: 'border-[#EBC3B2] dark:border-[#633223]',
        hex: '#C84B1D',
      };
    }
    return {
      label: 'Very Poor (EAQI)',
      guidance: 'Avoid strenuous outdoor activity, favor indoor alternatives, seal drafts, and use a certified particulate mask (N95/FFP2) if travel is necessary.',
      outdoorSafe: false,
      textColorClass: 'text-[#991B1B] dark:text-[#FCA5A5]',
      accentBgClass: 'bg-[#FCECEC] dark:bg-[#38181A]',
      borderClass: 'border-[#E8BABA] dark:border-[#66262A]',
      hex: '#B91C1C',
    };
  }

  // US EPA AQI Scale (0 - 500)
  if (value <= 50) {
    return {
      label: 'Good',
      guidance: 'Air quality is satisfactory with low air pollution risk. Good window for walking, cycling, and natural home ventilation.',
      outdoorSafe: true,
      textColorClass: 'text-[#174C3A] dark:text-[#A7C9AE]',
      accentBgClass: 'bg-[#E9F3EC] dark:bg-[#163127]',
      borderClass: 'border-[#B9D8C2] dark:border-[#245140]',
      hex: '#174C3A',
    };
  }
  if (value <= 100) {
    return {
      label: 'Moderate',
      guidance: 'Acceptable for most people. Unusually sensitive individuals may prefer lighter outdoor exertion away from busy roads.',
      outdoorSafe: true,
      textColorClass: 'text-[#8C5B09] dark:text-[#F2CE85]',
      accentBgClass: 'bg-[#FCF6E8] dark:bg-[#322814]',
      borderClass: 'border-[#EAD6A7] dark:border-[#59461E]',
      hex: '#B07612',
    };
  }
  if (value <= 150) {
    return {
      label: 'Unhealthy for Sensitive Groups',
      guidance: 'Children, older adults, and people sensitive to air pollution should shorten strenuous outdoor activity and prioritize cleaner indoor air.',
      outdoorSafe: false,
      textColorClass: 'text-[#A63A14] dark:text-[#F5A07D]',
      accentBgClass: 'bg-[#FDF0EA] dark:bg-[#361D15]',
      borderClass: 'border-[#EBC3B2] dark:border-[#633223]',
      hex: '#C84B1D',
    };
  }
  if (value <= 200) {
    return {
      label: 'Unhealthy',
      guidance: 'Move exercise indoors, close exterior windows during peak smog hours, and reduce unnecessary road travel.',
      outdoorSafe: false,
      textColorClass: 'text-[#991B1B] dark:text-[#FCA5A5]',
      accentBgClass: 'bg-[#FCECEC] dark:bg-[#38181A]',
      borderClass: 'border-[#E8BABA] dark:border-[#66262A]',
      hex: '#B91C1C',
    };
  }
  if (value <= 300) {
    return {
      label: 'Very Unhealthy',
      guidance: 'Avoid outdoor exertion. Keep windows closed, run HEPA filtration indoors, and use a well-fitted N95/KN95/FFP2 respirator if stepping outside.',
      outdoorSafe: false,
      textColorClass: 'text-[#6B21A8] dark:text-[#D8B4FE]',
      accentBgClass: 'bg-[#F5EFFC] dark:bg-[#2A193B]',
      borderClass: 'border-[#D9C2F0] dark:border-[#4D2C6E]',
      hex: '#7E22CE',
    };
  }
  return {
    label: 'Hazardous',
    guidance: 'Severe pollution episode. Remain indoors in a filtered room where possible, postpone outdoor activities, and follow local official health advisories.',
    outdoorSafe: false,
    textColorClass: 'text-[#7F1D1D] dark:text-[#FECACA]',
    accentBgClass: 'bg-[#F9E6E8] dark:bg-[#3B1319]',
    borderClass: 'border-[#E2B0B6] dark:border-[#6E222D]',
    hex: '#881337',
  };
}

export function formatRelativeTimestamp(iso: string | null): string {
  if (!iso) return 'Timestamp unavailable';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Timestamp unavailable';
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.round(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins} min ago`;
  const diffHours = Math.round(diffMins / 60);
  if (diffHours < 24) return `${diffHours} hr ago`;
  const diffDays = Math.round(diffHours / 24);
  return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;
}

export function computeFreshness(iso: string | null): 'live' | 'recent' | 'stale' | 'unavailable' {
  if (!iso) return 'unavailable';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 'unavailable';
  const ageHours = (Date.now() - ts) / 3600000;
  if (ageHours <= 2) return 'live';
  if (ageHours <= 6) return 'recent';
  return 'stale';
}

export function getGreetingByLocalHour(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning! Let's make today a little cleaner.";
  if (h < 17) return "Good afternoon! Let's keep today's air footprint lighter.";
  return "Good evening! Let's wind down with cleaner indoor air.";
}
