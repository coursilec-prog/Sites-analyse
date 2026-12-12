import type { TradeTemplate } from '../../src/schema';
import { carportTemplate } from './carport';
import { climatisationTemplate } from './climatisation';
import { clotureTemplate } from './cloture';
import { energyDemoClient } from './energie';
import { pacTemplate } from './pac';
import { immobilierDemoClient, immobilierTemplate } from './immobilier';
import { pergolaTemplate } from './pergola';
import { photovoltaiqueTemplate } from './photovoltaique';
import { piscineTemplate } from './piscine';
import { demoClient, toConfigJson, withFrenchTypography } from './shared';
import { terrasseTemplate } from './terrasse';
import { verandaTemplate } from './veranda';

export const exteriorTemplates: TradeTemplate[] = [pergolaTemplate, carportTemplate, verandaTemplate, clotureTemplate];
exteriorTemplates.push(terrasseTemplate);
exteriorTemplates.push(piscineTemplate);

/** Famille Énergie : leurs démonstrations affichent le bandeau France Rénov'. */
export const energyTemplates: TradeTemplate[] = [pacTemplate, climatisationTemplate, photovoltaiqueTemplate];

/** Chemin relatif à `configs/` -> contenu JSON. */
export function generatedConfigs(): Record<string, string> {
  const files: Record<string, string> = {};
  for (const template of exteriorTemplates) {
    files[`templates/${template.id}.json`] = toConfigJson(withFrenchTypography(template));
    files[`clients/demo-${template.id}/config.json`] = toConfigJson(withFrenchTypography(demoClient(template.id)));
  }
  for (const template of energyTemplates) {
    files[`templates/${template.id}.json`] = toConfigJson(withFrenchTypography(template));
    files[`clients/demo-${template.id}/config.json`] = toConfigJson(withFrenchTypography(energyDemoClient(template.id)));
  }
  files[`templates/${immobilierTemplate.id}.json`] = toConfigJson(withFrenchTypography(immobilierTemplate));
  files[`clients/demo-${immobilierTemplate.id}/config.json`] = toConfigJson(withFrenchTypography(immobilierDemoClient()));
  return files;
}
