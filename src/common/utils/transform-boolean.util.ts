import { Transform } from 'class-transformer';

export const toBoolean = (value: unknown): unknown => {
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === '1') return true;
  if (value === 'false' || value === '0') return false;
  return value;
};

export const TransformBoolean = () =>
  Transform(({ value }) => toBoolean(value));
