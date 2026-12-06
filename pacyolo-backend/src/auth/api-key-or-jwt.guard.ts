import {
  Injectable,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { DataSource } from 'typeorm';
import { Empresa } from '../empresas/entities/empresa.entity.js';

/**
 * Guardia híbrido para endpoints de Integración Externa (API-First):
 * Permite autenticación mediante header `X-Pacyolo-Api-Key` (ERP / POS / Shopify)
 * o mediante Bearer JWT estándar del ERP.
 */
@Injectable()
export class ApiKeyOrJwtGuard extends AuthGuard('jwt') {
  constructor(@Optional() private readonly dataSource?: DataSource) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const apiKeyHeader = request.headers?.['x-pacyolo-api-key'];
    const apiKey = Array.isArray(apiKeyHeader) ? apiKeyHeader[0] : apiKeyHeader;

    if (apiKey && typeof apiKey === 'string' && apiKey.trim().length > 0) {
      if (!this.dataSource) {
        throw new UnauthorizedException('DataSource no disponible para validar API Key.');
      }

      const empresa = await this.dataSource
        .getRepository(Empresa)
        .findOne({ where: { api_key_integracion: apiKey.trim() } });

      if (!empresa || !empresa.activo) {
        throw new UnauthorizedException('X-Pacyolo-Api-Key inválida o empresa suspendida.');
      }

      const bodyEmpresaId = request.body?.empresa_id;
      if (bodyEmpresaId && bodyEmpresaId !== empresa.id) {
        throw new ForbiddenException(
          'La X-Pacyolo-Api-Key proporcionada no corresponde al empresa_id del documento.',
        );
      }

      request.empresaApiKey = empresa;
      return true;
    }

    return (await super.canActivate(context)) as boolean;
  }
}
