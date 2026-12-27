// Shared multilingual DropsEnabled tag matching logic used by the live web tester
// and mirrored inside the exported Chrome extension's drops_matcher.js.

export const CANONICAL_DROPS_TAG_ID = 'c2542d6d-cd10-4532-919b-3d19f30a768b';

export interface DropsTagLanguageOption {
  code: string;
  label: string;
  tag: string;
}

export const DEFAULT_DROPS_TAG = 'DropsEnabled';

export const DROPS_TAG_LANGUAGES: DropsTagLanguageOption[] = [
  { code: 'en', label: 'English — DropsEnabled (Default)', tag: 'DropsEnabled' },
  { code: 'sv', label: 'Swedish — DropsAktiverat', tag: 'DropsAktiverat' },
  { code: 'de', label: 'German — DropsAktiviert', tag: 'DropsAktiviert' },
  { code: 'fr', label: 'French — DropsActivés', tag: 'DropsActivés' },
  { code: 'es', label: 'Spanish — DropsActivados', tag: 'DropsActivados' },
  { code: 'pt', label: 'Portuguese — DropsAtivados', tag: 'DropsAtivados' },
  { code: 'it', label: 'Italian — DropsAbilitati', tag: 'DropsAbilitati' },
  { code: 'nl', label: 'Dutch — DropsIngeschakeld', tag: 'DropsIngeschakeld' },
  { code: 'pl', label: 'Polish — DropsWłączone', tag: 'DropsWłączone' },
  { code: 'tr', label: 'Turkish — DropsAçık', tag: 'DropsAçık' },
  { code: 'ru', label: 'Russian — DropsВключены', tag: 'DropsВключены' },
  { code: 'ja', label: 'Japanese — ドロップ有効', tag: 'ドロップ有効' },
  { code: 'ko', label: 'Korean — 드롭스활성화', tag: '드롭스활성화' },
  { code: 'zh', label: 'Chinese — 已启用掉宝', tag: '已启用掉宝' },
];

export const BUILT_IN_DROPS_LABELS: string[] = [
  // English
  'dropsenabled',
  'drops enabled',
  'dropsactivated',
  'drops activated',
  // Swedish / Nordic
  'dropsaktiverat',
  'drops aktiverat',
  'dropsaktiveret',
  'dropsaktivering',
  'dropskäytössä',
  // German (including common spelling variation requested)
  'dropsaktiviert',
  'drops aktiviert',
  'dropsaktiveirt',
  // French
  'dropsactivés',
  'dropsactives',
  'drops activés',
  'drops actifs',
  // Spanish / Portuguese
  'dropsactivados',
  'drops activados',
  'dropsativados',
  'drops ativados',
  'dropshabilitados',
  // Italian
  'dropsabilitati',
  'drops abilitati',
  'dropsattivi',
  // Dutch
  'dropsingeschakeld',
  'dropsgeactiveerd',
  // Polish / Czech / Hungarian
  'dropswłączone',
  'dropswlaczone',
  'dropsaktivní',
  'dropsbekapcsolva',
  // Turkish
  'dropsaçık',
  'dropsacik',
  'dropsetkin',
  // Russian / Ukrainian
  'dropsвключены',
  'включеныdrops',
  'дропывключены',
  'dropsувімкнено',
  // CJK
  'ドロップ有効',
  'ドロップあり',
  '드롭스활성화',
  '드롭스',
  '已启用掉宝',
  '已啟用掉寶',
  '掉落启用',
];

const DROPS_REGEX = /(?:drops|дроп|ドロップ|드롭|掉宝|掉寶).{0,6}(?:enabled|aktiv|activ|ativ|habilit|abilit|active|attivi|ingesch|włącz|wlacz|açık|acik|etkin|включ|увімк|bekap|有効|あり|활성|启用|啟用)/i;

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s_-]+/g, '');
}

// Fast Levenshtein distance for catching minor typo variants like DropsAktiveirt
function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

export interface TagMatchResult {
  matched: boolean;
  method: 'tag_id' | 'exact_dictionary' | 'regex' | 'fuzzy' | 'none';
  matchedRule: string;
}

export function testDropsTag(
  input: string,
  customTags: string[] = []
): TagMatchResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { matched: false, method: 'none', matchedRule: 'Empty input' };
  }

  if (trimmed.toLowerCase() === CANONICAL_DROPS_TAG_ID) {
    return {
      matched: true,
      method: 'tag_id',
      matchedRule: `Canonical Twitch tag UUID (${CANONICAL_DROPS_TAG_ID})`,
    };
  }

  const normalizedInput = normalizeText(trimmed);
  const allTags = [...BUILT_IN_DROPS_LABELS, ...customTags];

  for (const candidate of allTags) {
    if (normalizeText(candidate) === normalizedInput) {
      return {
        matched: true,
        method: 'exact_dictionary',
        matchedRule: `Matched dictionary entry "${candidate}"`,
      };
    }
  }

  if (DROPS_REGEX.test(trimmed)) {
    return {
      matched: true,
      method: 'regex',
      matchedRule: 'Matched multilingual Drops pattern',
    };
  }

  // Fuzzy match for short typo transpositions (e.g. DropsAktiveirt vs DropsAktiviert)
  if (normalizedInput.startsWith('drops') && normalizedInput.length >= 9) {
    for (const candidate of allTags) {
      const normCandidate = normalizeText(candidate);
      if (
        normCandidate.startsWith('drops') &&
        Math.abs(normCandidate.length - normalizedInput.length) <= 2 &&
        levenshtein(normalizedInput, normCandidate) <= 2
      ) {
        return {
          matched: true,
          method: 'fuzzy',
          matchedRule: `Close match to "${candidate}" (edit distance <= 2)`,
        };
      }
    }
  }

  return {
    matched: false,
    method: 'none',
    matchedRule: 'No matching DropsEnabled tag found',
  };
}
