import {
  Injectable,
  ConflictException,
  NotFoundException,
  Optional,
  Logger,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes } from 'crypto';
import { Empresa } from './entities/empresa.entity.js';
import { CreateEmpresaDto } from './dto/create-empresa.dto.js';
import { calcularDigitoVerificacion } from '../common/utils/dian-nit.util.js';
import { PucService } from '../puc/puc.service.js';
import { ImpuestosService } from '../impuestos/impuestos.service.js';
import { MapeoService } from '../mapeo/mapeo.service.js';

@Injectable()
export class EmpresasService {
  private readonly logger = new Logger(EmpresasService.name);

  constructor(
    @InjectRepository(Empresa)
    private readonly empresaRepo: Repository<Empresa>,
    @Optional()
    private readonly moduleRef?: ModuleRef,
  ) {}

  async create(dto: CreateEmpresaDto): Promise<Empresa> {
    const nitLimpio = dto.nit.trim();
    const existe = await this.empresaRepo.findOne({ where: { nit: nitLimpio } });
    if (existe) {
      throw new ConflictException(`Ya existe una empresa con el NIT ${nitLimpio}`);
    }

    const dvCalculado = dto.dv ? dto.dv : String(calcularDigitoVerificacion(nitLimpio));
    const apiKey = `pcy_${randomBytes(24).toString('hex')}`;

    const nueva = this.empresaRepo.create({
      ...dto,
      nit: nitLimpio,
      dv: dvCalculado,
      api_key_integracion: apiKey,
    });

    const guardada = await this.empresaRepo.save(nueva);
    await this.sembrarPlantillasBaseTenant(guardada.id);
    return guardada;
  }

  /**
   * Bootstrap automático Multi-Tenant: siembra PUC NIIF, Impuestos y Plantillas de Mapeo
   * para que toda nueva empresa nazca 100% operativa.
   */
  private async sembrarPlantillasBaseTenant(empresaId: string): Promise<void> {
    if (!this.moduleRef) return;
    try {
      const pucService = this.moduleRef.get(PucService, { strict: false });
      if (pucService) await pucService.sembrarPucEmpresa(empresaId);

      const impuestosService = this.moduleRef.get(ImpuestosService, { strict: false });
      if (impuestosService) await impuestosService.sembrarReglasEstandar(empresaId);

      const mapeoService = this.moduleRef.get(MapeoService, { strict: false });
      if (mapeoService) await mapeoService.sembrarPlantillasEstandar(empresaId);
    } catch (err: any) {
      this.logger.warn(`Bootstrap automático parcial para empresa ${empresaId}: ${err?.message}`);
    }
  }

  async findAll(): Promise<Empresa[]> {
    return await this.empresaRepo.find({
      order: { razon_social: 'ASC' },
    });
  }

  async findOne(id: string): Promise<Empresa> {
    const empresa = await this.empresaRepo.findOne({ where: { id } });
    if (!empresa) {
      throw new NotFoundException(`Empresa con ID ${id} no encontrada`);
    }
    return empresa;
  }

  async findByNit(nit: string): Promise<Empresa | null> {
    return await this.empresaRepo.findOne({ where: { nit: nit.trim() } });
  }

  async regenerarApiKey(id: string): Promise<{ api_key: string }> {
    const empresa = await this.findOne(id);
    empresa.api_key_integracion = `pcy_${randomBytes(24).toString('hex')}`;
    await this.empresaRepo.save(empresa);
    return { api_key: empresa.api_key_integracion };
  }

  async toggleEstado(id: string, activo: boolean): Promise<Empresa> {
    const empresa = await this.findOne(id);
    empresa.activo = activo;
    return await this.empresaRepo.save(empresa);
  }
}
