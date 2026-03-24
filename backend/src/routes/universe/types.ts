export const UNIVERSE_ASSET_TYPES = ['character', 'creature', 'place', 'rule', 'story'] as const;
export type UniverseAssetType = (typeof UNIVERSE_ASSET_TYPES)[number];

export function normalizeUniverseAssetType(input?: string): UniverseAssetType {
  if (input === 'character' || input === 'creature' || input === 'place' || input === 'rule' || input === 'story') {
    return input;
  }
  return 'story';
}
