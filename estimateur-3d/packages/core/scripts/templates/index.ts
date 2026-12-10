import type { TradeTemplate } from '../../src/schema';
import { carportTemplate } from './carport';
import { clotureTemplate } from './cloture';
import { pergolaTemplate } from './pergola';
import { piscineTemplate } from './piscine';
import { demoClient, toConfigJson, withFrenchTypography } from './shared';
import { terrasseTemplate } from './terrasse';
import { verandaTemplate } from './veranda';

export const exteriorTemplates: TradeTemplate[] = [pergolaTemplate, carportTemplate, verandaTemplate, clotureTemplate];
exteriorTemplates.push(terrasseTemplate);
exteriorTemplates.push(piscineTemplate);

/** Chemin relatif à `configs/` -> contenu JSON. */
export function generatedConfigs(): Record<string, string> {
  const files: Record<string, string> = {};
  for (const template of exteriorTemplates) {
    files[`templates/${template.id}.json`] = toConfigJson(withFrenchTypography(template));
    files[`clients/demo-${template.id}/config.json`] = toConfigJson(withFrenchTypography(demoClient(template.id)));
  }
  return files;
}
