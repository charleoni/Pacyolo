import 'reflect-metadata';
import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';

dotenv.config();

/**
 * DataSource para ejecución de migraciones TypeORM CLI fuera de NestJS en producción.
 */
export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || '100.120.112.79',
  port: Number(process.env.DB_PORT || 5432),
  username: process.env.DB_USERNAME || 'propiedad_horizontal_dev',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'pacyolo_dev',
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  entities: ['dist/**/*.entity.js'],
  migrations: ['dist/migrations/*.js'],
  synchronize: false,
});
