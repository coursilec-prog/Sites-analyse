/**
 * The end of every email, written by code and never by the model: who writes (signature, legal
 * identity, postal address, from the local `data/config/sender.json`), where the address comes from,
 * and how to stop receiving anything.
 */
import { NBSP } from '@e3d/legal';
import type { SenderIdentity } from '../config';

export const OPT_OUT = `Pour ne plus rien recevoir, répondez «${NBSP}stop${NBSP}».`;

export function sourceSentence(originLabel: string): string {
  return `Adresse issue ${originLabel}.`;
}

export function footer(sender: SenderIdentity, originLabel: string): string {
  return [sender.signature, `${sender.legalIdentity} · ${sender.postalAddress}`, `${sourceSentence(originLabel)} ${OPT_OUT}`].join('\n');
}
