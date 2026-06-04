import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';

export function IsNotInPast(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isNotInPast',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown): boolean {
          if (value === undefined || value === null) return true;
          if (typeof value !== 'string' && !(value instanceof Date)) {
            return false;
          }
          const ms =
            value instanceof Date ? value.getTime() : new Date(value).getTime();
          if (Number.isNaN(ms)) return false;
          return ms >= Date.now();
        },
        defaultMessage(args: ValidationArguments): string {
          return `${args.property} cannot be in the past`;
        },
      },
    });
  };
}
