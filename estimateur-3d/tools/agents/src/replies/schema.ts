import * as v from 'valibot';
import { REPLY_CLASSES } from './rules';

/** What the light model may answer for a reply: a class and, when one is useful, a draft answer. */
export const ReplyClassificationSchema = v.strictObject({
  class: v.picklist(REPLY_CLASSES),
  draft: v.nullable(v.pipe(v.string(), v.minLength(10), v.maxLength(1200))),
});

export type ReplyClassification = v.InferOutput<typeof ReplyClassificationSchema>;
