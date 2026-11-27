//! Dynamic campaign catalog with case-insensitive alias resolution and
//! zero hardcoded sector-count assumptions.

use std::collections::HashMap;

use crate::error::DomainError;
use crate::schema::{validate_campaign, CampaignFile, SectorDef};

/// Registry of validated [`CampaignFile`]s in display order.
#[derive(Debug, Clone, Default)]
pub struct CampaignCatalog {
    campaigns: Vec<CampaignFile>,
    id_to_pos: HashMap<String, usize>,
    alias_to_id: HashMap<String, String>,
}

impl CampaignCatalog {
    /// Creates an empty campaign catalog.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Validates and registers a campaign in the catalog.
    pub fn register(&mut self, campaign: CampaignFile) -> Result<(), DomainError> {
        validate_campaign(&campaign).map_err(|source| DomainError::InvalidCampaignPack {
            campaign_id: campaign.id.clone(),
            source,
        })?;

        let canonical_lower = campaign.id.to_ascii_lowercase();
        let pos = self.campaigns.len();
        self.alias_to_id
            .insert(canonical_lower.clone(), campaign.id.clone());
        for alias in &campaign.aliases {
            let trimmed = alias.trim().to_ascii_lowercase();
            if !trimmed.is_empty() {
                self.alias_to_id.insert(trimmed, campaign.id.clone());
            }
        }
        self.id_to_pos.insert(campaign.id.clone(), pos);
        self.campaigns.push(campaign);
        Ok(())
    }

    /// Parses and registers a campaign from a JSON string.
    pub fn register_json(&mut self, json: &str) -> Result<(), DomainError> {
        let campaign: CampaignFile = serde_json::from_str(json)
            .map_err(|err| DomainError::UnknownCampaign(err.to_string()))?;
        self.register(campaign)
    }

    /// Resolves a campaign ID or alias (case-insensitive) to its canonical ID.
    #[must_use]
    pub fn resolve_campaign_id(&self, query: &str) -> Option<&str> {
        let key = query.trim().to_ascii_lowercase();
        self.alias_to_id.get(&key).map(String::as_str)
    }

    /// Looks up a campaign by canonical ID or case-insensitive alias.
    pub fn get(&self, id_or_alias: &str) -> Result<&CampaignFile, DomainError> {
        let canonical = self
            .resolve_campaign_id(id_or_alias)
            .ok_or_else(|| DomainError::UnknownCampaign(id_or_alias.to_string()))?;
        let pos = self
            .id_to_pos
            .get(canonical)
            .copied()
            .ok_or_else(|| DomainError::UnknownCampaign(id_or_alias.to_string()))?;
        self.campaigns
            .get(pos)
            .ok_or_else(|| DomainError::UnknownCampaign(id_or_alias.to_string()))
    }

    /// Returns all registered campaigns in registration order.
    #[must_use]
    pub fn campaigns(&self) -> &[CampaignFile] {
        &self.campaigns
    }

    /// Returns the number of sectors in the given campaign.
    pub fn sector_count(&self, campaign_id: &str) -> Result<usize, DomainError> {
        Ok(self.get(campaign_id)?.sectors.len())
    }

    /// Returns the sector definition matching `sector_index` in the given campaign.
    pub fn sector(
        &self,
        campaign_id: &str,
        sector_index: usize,
    ) -> Result<&SectorDef, DomainError> {
        let campaign = self.get(campaign_id)?;
        campaign
            .sectors
            .iter()
            .find(|s| s.index == sector_index)
            .ok_or_else(|| DomainError::UnknownSector {
                campaign_id: campaign.id.clone(),
                sector_index,
            })
    }

    /// Returns the first sector's index in the given campaign.
    pub fn first_sector_index(&self, campaign_id: &str) -> Result<usize, DomainError> {
        let campaign = self.get(campaign_id)?;
        campaign
            .sectors
            .first()
            .map(|s| s.index)
            .ok_or_else(|| DomainError::UnknownSector {
                campaign_id: campaign.id.clone(),
                sector_index: 1,
            })
    }

    /// Returns the last sector's index in the given campaign.
    pub fn last_sector_index(&self, campaign_id: &str) -> Result<usize, DomainError> {
        let campaign = self.get(campaign_id)?;
        campaign
            .sectors
            .last()
            .map(|s| s.index)
            .ok_or_else(|| DomainError::UnknownSector {
                campaign_id: campaign.id.clone(),
                sector_index: 1,
            })
    }

    /// Returns `true` if `sector_index` is the final sector in the campaign.
    pub fn is_last_sector(
        &self,
        campaign_id: &str,
        sector_index: usize,
    ) -> Result<bool, DomainError> {
        Ok(self.last_sector_index(campaign_id)? == sector_index)
    }

    /// Returns the next sector index after `sector_index`, or `None` if it is the last sector.
    pub fn next_sector_index(
        &self,
        campaign_id: &str,
        sector_index: usize,
    ) -> Result<Option<usize>, DomainError> {
        let campaign = self.get(campaign_id)?;
        let pos = campaign
            .sectors
            .iter()
            .position(|s| s.index == sector_index)
            .ok_or_else(|| DomainError::UnknownSector {
                campaign_id: campaign.id.clone(),
                sector_index,
            })?;
        Ok(campaign.sectors.get(pos + 1).map(|s| s.index))
    }
}
