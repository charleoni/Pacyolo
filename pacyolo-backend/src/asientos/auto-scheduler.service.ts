import { Injectable, Logger, OnModuleInit, OnModuleDestroy, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AsientoRecurrente } from './entities/asiento-recurrente.entity.js';
import { AsientosRecurrentesService } from './asientos-recurrentes.service.js';

/**
 * Ejecutor automático configurable para asientos contables recurrentes vencidos.
 * Activable en producción mediante ENABLE_AUTO_SCHEDULER=true en .env (y ejecutables bajo demanda).
 */
@Injectable()
export class AutoSchedulerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AutoSchedulerService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    @InjectRepository(AsientoRecurrente)
    private readonly recurrenteRepo: Repository<AsientoRecurrente>,
    private readonly recurrentesService: AsientosRecurrentesService,
    @Optional()
    private readonly configService?: ConfigService,
  ) {}

  onModuleInit(): void {
    const enabled = this.configService?.get<string>('ENABLE_AUTO_SCHEDULER') === 'true';
    if (!enabled) return;

    const intervalMin = Math.max(15, Number(this.configService?.get<string>('SCHEDULER_INTERVAL_MIN', '60')));
    this.logger.log(`AutoSchedulerService activo: revisión cada ${intervalMin} min.`);
    this.timer = setInterval(() => {
      this.ejecutarCicloTodasEmpresas().catch((err) =>
        this.logger.error(`Error en AutoSchedulerService: ${err?.message}`),
      );
    }, intervalMin * 60 * 1000);
    // No mantener el proceso vivo artificialmente al apagar
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async ejecutarCicloTodasEmpresas(fechaCorte?: string) {
    const corte = fechaCorte || new Date().toISOString().slice(0, 10);
    const activas = await this.recurrenteRepo.find({ where: { activo: true } });
    const empresasUnicas = [...new Set(activas.map((r) => r.empresa_id))];

    const resumen: Array<{ empresa_id: string; ejecutadas: number; omitidas: number }> = [];
    for (const empId of empresasUnicas) {
      const res = await this.recurrentesService.ejecutarVencidos(empId, corte);
      resumen.push({
        empresa_id: empId,
        ejecutadas: res.total_ejecutadas,
        omitidas: res.omitidas.length,
      });
    }
    return {
      fecha_corte: corte,
      empresas_evaluadas: empresasUnicas.length,
      resumen,
    };
  }
}
