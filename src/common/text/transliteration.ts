type LatinRule = { match: string; to: readonly string[] };

const LATIN_TO_CYRILLIC: readonly LatinRule[] = [
  { match: 'shch', to: ['щ'] },
  { match: 'yo', to: ['ё', 'йо'] },
  { match: 'yu', to: ['ю'] },
  { match: 'ya', to: ['я'] },
  { match: 'zh', to: ['ж'] },
  { match: 'kh', to: ['х'] },
  { match: 'ts', to: ['ц'] },
  { match: 'ch', to: ['ч'] },
  { match: 'sh', to: ['ш'] },
  { match: 'a', to: ['а'] },
  { match: 'b', to: ['б'] },
  { match: 'v', to: ['в'] },
  { match: 'g', to: ['г'] },
  { match: 'd', to: ['д'] },
  { match: 'e', to: ['е'] },
  { match: 'z', to: ['з'] },
  { match: 'i', to: ['и'] },
  { match: 'y', to: ['й'] },
  { match: 'k', to: ['к'] },
  { match: 'l', to: ['л'] },
  { match: 'm', to: ['м'] },
  { match: 'n', to: ['н'] },
  { match: 'o', to: ['о'] },
  { match: 'p', to: ['п'] },
  { match: 'r', to: ['р'] },
  { match: 's', to: ['с'] },
  { match: 't', to: ['т'] },
  { match: 'u', to: ['у'] },
  { match: 'f', to: ['ф'] },
  { match: "'", to: ['ь'] },
];

const CYRILLIC_TO_LATIN: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ъ: '',
  ы: 'y',
  ь: "'",
  э: 'e',
  ю: 'yu',
  я: 'ya',
};

const HAS_LATIN = /[a-zA-Z']/;
const HAS_CYRILLIC = /[Ѐ-ӿ]/;

export function latinToCyrillic(input: string): string[] {
  const lower = input.toLowerCase();
  let variants: string[] = [''];
  let i = 0;
  while (i < lower.length) {
    let matched = false;
    for (const rule of LATIN_TO_CYRILLIC) {
      if (lower.startsWith(rule.match, i)) {
        variants = variants.flatMap((v) => rule.to.map((t) => v + t));
        i += rule.match.length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      const ch = lower[i];
      variants = variants.map((v) => v + ch);
      i += 1;
    }
  }
  return [...new Set(variants)];
}

export function cyrillicToLatin(input: string): string {
  let out = '';
  for (const ch of input) {
    const lower = ch.toLowerCase();
    const mapped = CYRILLIC_TO_LATIN[lower];
    out += mapped !== undefined ? mapped : ch;
  }
  return out;
}

export function transliterationVariants(input: string): string[] {
  const trimmed = input.trim();
  if (!trimmed) return [];

  const variants = new Set<string>([trimmed]);
  if (HAS_LATIN.test(trimmed)) {
    for (const v of latinToCyrillic(trimmed)) variants.add(v);
  }
  if (HAS_CYRILLIC.test(trimmed)) {
    variants.add(cyrillicToLatin(trimmed));
  }
  return [...variants].filter(Boolean);
}
