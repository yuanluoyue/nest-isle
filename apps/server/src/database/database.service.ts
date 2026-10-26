import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle } from 'drizzle-orm/postgres-js';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

@Injectable()
export class DatabaseService implements OnModuleInit {
  private readonly logger = new Logger(DatabaseService.name);
  public readonly db: PostgresJsDatabase<typeof schema>;
  private readonly client: ReturnType<typeof postgres>;

  constructor(private configService: ConfigService) {
    this.client = postgres({
      host: configService.getOrThrow<string>('database.host'),
      port: configService.getOrThrow<number>('database.port'),
      database: configService.getOrThrow<string>('database.name'),
      username: configService.getOrThrow<string>('database.user'),
      password: configService.getOrThrow<string>('database.password'),
    });
    this.db = drizzle(this.client, { schema });
  }

  async onModuleInit() {
    await this.db
      .select({ one: schema.sysUser.id })
      .from(schema.sysUser)
      .limit(1);
    this.logger.log('Database connected');
  }
}
