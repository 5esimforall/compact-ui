/**
 * Foundry V13 configuration augmentations for Compact UI.
 * Core Foundry globals and types are provided by `fvtt-types`.
 * Kept outside module/ so release archives remain zero-build native ESM.
 */

import type { CompactUiApi } from "./compact-ui.d.ts";

declare module "fvtt-types/configuration" {
  interface ModuleConfig {
    "compact-ui": {
      api?: CompactUiApi;
    };
  }

  interface SettingConfig {
    "compact-ui.compactScenes": boolean;
    "compact-ui.compactActors": boolean;
    "compact-ui.compactItems": boolean;
    "compact-ui.compactJournal": boolean;
    "compact-ui.compactTables": boolean;
    "compact-ui.compactCards": boolean;
    "compact-ui.compactCompendiums": boolean;
    "compact-ui.compactMacros": boolean;
    "compact-ui.compactDirectoryButtons": boolean;
    "compact-ui.compactWindowBar": boolean;
    "compact-ui.compactChat": boolean;
  }
}
