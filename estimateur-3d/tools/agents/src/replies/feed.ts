/**
 * Events from the sending platform (sent, bounce, complaint, unsubscribe, reply), behind an
 * adapter. Live: a Smartlead webhook stored by a small Worker, or polling of the Smartlead API; not
 * connected in this version. Simulation: `fixtures/smartlead/events.json`.
 */
import * as v from 'valibot';
import { AdapterNotConnectedError, fixtureText } from '../web/http';

export const EventSchema = v.strictObject({
  id: v.pipe(v.string(), v.regex(/^[A-Za-z0-9_-]{1,80}$/)),
  type: v.picklist(['sent', 'bounce', 'complaint', 'unsubscribe', 'reply']),
  campaign: v.pipe(v.string(), v.maxLength(120)),
  email: v.pipe(v.string(), v.maxLength(254)),
  step: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(4))),
  at: v.pipe(v.string(), v.isoTimestamp()),
  mailbox: v.optional(v.pipe(v.string(), v.maxLength(254))),
  bounce: v.optional(v.picklist(['hard', 'soft'])),
  subject: v.optional(v.pipe(v.string(), v.maxLength(300))),
  text: v.optional(v.pipe(v.string(), v.maxLength(20_000))),
});

export type SendingEvent = v.InferOutput<typeof EventSchema>;

export interface ReplyFeed {
  fetch(): Promise<SendingEvent[]>;
}

export class FixtureReplyFeed implements ReplyFeed {
  async fetch(): Promise<SendingEvent[]> {
    return v.parse(v.array(EventSchema), JSON.parse(fixtureText('smartlead', 'events.json')));
  }
}

export class ReplyFeedNotConnected implements ReplyFeed {
  async fetch(): Promise<SendingEvent[]> {
    throw new AdapterNotConnectedError('replyFeed', 'webhook Smartlead vers un Worker (ou lecture de l’API Smartlead) et sa clé');
  }
}
