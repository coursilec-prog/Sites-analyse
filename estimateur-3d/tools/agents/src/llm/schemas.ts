import { toJsonSchema } from '@valibot/to-json-schema';
import { SequenceSchema } from '../copy/schema';
import { ReplyClassificationSchema } from '../replies/schema';

/** JSON Schemas given to the model, generated from the valibot schemas that check its answers. */
export const JSON_SCHEMAS: Readonly<Record<string, object>> = {
  'copy-sequence': toJsonSchema(SequenceSchema, { errorMode: 'throw', target: 'draft-2020-12' }),
  'reply-classification': toJsonSchema(ReplyClassificationSchema, { errorMode: 'throw', target: 'draft-2020-12' }),
};
