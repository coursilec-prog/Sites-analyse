import type { TradeTemplate } from '../../src/schema';
import { carportTemplate } from './carport';
import { clotureTemplate } from './cloture';
import { immobilierDemoClient, immobilierTemplate } from './immobilier';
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
  files[`templates/${immobilierTemplate.id}.json`] = toConfigJson(withFrenchTypography(immobilierTemplate));
  files[`clients/demo-${immobilierTemplate.id}/config.json`] = toConfigJson(withFrenchTypography(immobilierDemoClient()));
  return files;
}
