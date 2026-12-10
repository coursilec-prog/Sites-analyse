/**
 * What the model may answer for a sequence: 3 or 4 emails, each a subject, a body and a delay.
 * Strict: any other key is refused. The JSON Schema given to the model is generated from it
 * (`schemas/copy-sequence.json`, checked by a test).
 */
import * as v from 'valibot';

export const PLACEHOLDERS = ['{{entreprise}}', '{{lien_demo}}'] as const;

export const SequenceSchema = v.strictObject({
  emails: v.pipe(
    v.array(
      v.strictObject({
        subject: v.pipe(v.string(), v.minLength(3), v.maxLength(70)),
        body: v.pipe(v.string(), v.minLength(20), v.maxLength(700)),
        delayDays: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(21)),
      }),
    ),
    v.minLength(3),
    v.maxLength(4),
  ),
});

export type Sequence = v.InferOutput<typeof SequenceSchema>;
