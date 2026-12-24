import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';
export function IsSafeWebsiteUrl(options?: ValidationOptions) {
  return (target: object, propertyKey: string) =>
    registerDecorator({
      name: 'isSafeWebsiteUrl',
      target: target.constructor,
      propertyName: propertyKey,
      options,
      validator: {
        validate(value: unknown) {
          if (typeof value !== 'string') return false;
          try {
            const u = new URL(value);
            return (
              (u.protocol === 'http:' || u.protocol === 'https:') &&
              !u.username &&
              !u.password &&
              !!u.hostname
            );
          } catch {
            return false;
          }
        },
        defaultMessage(_: ValidationArguments) {
          return 'url must be a valid HTTP or HTTPS URL without credentials';
        },
      },
    });
}
