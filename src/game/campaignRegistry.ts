import type { CampaignConfig, CampaignId, PuzzleTemplate, SectorId } from './types';

export interface CampaignPack {
  id: CampaignId;
  config: CampaignConfig;
  puzzles: Record<SectorId, PuzzleTemplate[]>;
  sectorOrder: SectorId[];
  aliases?: string[];
}

const registry = new Map<CampaignId, CampaignPack>();
const aliasMap = new Map<string, CampaignId>();
const insertionOrder: CampaignId[] = [];

export function registerCampaign(pack: CampaignPack): void {
  if (!registry.has(pack.id)) {
    insertionOrder.push(pack.id);
  }
  registry.set(pack.id, pack);
  aliasMap.set(pack.id.toLowerCase(), pack.id);
  if (pack.aliases) {
    for (const alias of pack.aliases) {
      aliasMap.set(alias.toLowerCase(), pack.id);
    }
  }
}

export function getCampaignPack(campaignId: CampaignId): CampaignPack {
  const pack = registry.get(campaignId);
  if (!pack) {
    throw new Error(`Unknown campaign pack: ${campaignId}`);
  }
  return pack;
}

export function listCampaignPacks(): CampaignPack[] {
  return insertionOrder
    .map((id) => registry.get(id))
    .filter((pack): pack is CampaignPack => Boolean(pack));
}

export function resolveCampaignId(raw: string | null | undefined): CampaignId {
  if (!raw) return 'classic';
  return aliasMap.get(raw.trim().toLowerCase()) ?? 'classic';
}

export function getLastSectorId(campaignId: CampaignId): SectorId {
  const order = getCampaignPack(campaignId).sectorOrder;
  return order[order.length - 1];
}

export function isLastSector(campaignId: CampaignId, sectorId: SectorId): boolean {
  return getLastSectorId(campaignId) === sectorId;
}

export function getNextSectorId(campaignId: CampaignId, sectorId: SectorId): SectorId {
  const order = getCampaignPack(campaignId).sectorOrder;
  const idx = order.indexOf(sectorId);
  if (idx < 0 || idx >= order.length - 1) {
    return order[order.length - 1];
  }
  return order[idx + 1];
}
