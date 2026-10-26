import { Module } from '@nestjs/common';
import { JwtModule, type JwtSignOptions } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtStrategy } from './jwt.strategy';
import { PermissionService } from './permission.service';
import { PermissionsGuard } from './permissions.guard';
import { DataScopeService } from './data-scope.service';
import { LoginAttemptService } from './login-attempt.service';
import { SessionFeatureModule } from '../../modules/monitor/session/session.module';
import { DatabaseModule } from '../../database/database.module';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.getOrThrow<string>('jwt.secret'),
        signOptions: {
          // ms 的 StringValue 是模板字面量类型，env 来的字符串只能断言
          expiresIn: configService.get<string>(
            'jwt.expiresIn',
            '7d',
          ) as unknown as JwtSignOptions['expiresIn'],
        },
      }),
    }),
    SessionFeatureModule,
    DatabaseModule,
  ],
  providers: [
    JwtStrategy,
    PermissionService,
    PermissionsGuard,
    DataScopeService,
    LoginAttemptService,
  ],
  exports: [
    JwtModule,
    PassportModule,
    PermissionService,
    PermissionsGuard,
    DataScopeService,
    LoginAttemptService,
  ],
})
export class AuthModule {}
