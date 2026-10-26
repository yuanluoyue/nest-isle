import {
  registerDecorator,
  ValidationOptions,
  ValidationArguments,
} from 'class-validator';
import {
  validatePassword,
  DEFAULT_PASSWORD_RULE,
} from '../security/password-policy';

/**
 * 密码强度校验装饰器。
 *
 * 放在 DTO 层而不是 service 层：注册、改密、找回密码、管理员重置、
 * 后台建用户五条路径都会写密码，service 层逐个加校验迟早漏一个。
 * 挂在 DTO 上，只要走 class-validator 就自动生效。
 */
export function IsSafePassword(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isSafePassword',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown): boolean {
          if (typeof value !== 'string') return false;
          return validatePassword(value, DEFAULT_PASSWORD_RULE).ok;
        },
        defaultMessage(args: ValidationArguments): string {
          const value: unknown = args.value;
          if (typeof value !== 'string') return '密码格式不正确';
          return (
            validatePassword(value, DEFAULT_PASSWORD_RULE).message ??
            '密码不符合强度要求'
          );
        },
      },
    });
  };
}
