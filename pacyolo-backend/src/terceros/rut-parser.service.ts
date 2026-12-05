import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface DatosRutExtraidos {
  tipo_persona: 'NATURAL' | 'JURIDICA';
  tipo_identificacion: 'NIT' | 'CC';
  numero_identificacion: string;
  digito_verificacion?: number;
  razon_social?: string;
  primer_apellido?: string;
  segundo_apellido?: string;
  primer_nombre?: string;
  otros_nombres?: string;
  nombre_completo: string;
  direccion?: string;
  email?: string;
  telefono?: string;
  departamento_nombre?: string;
  ciudad_nombre?: string;
  actividad_economica_ciiu?: string;
  responsabilidades_fiscales?: string;
  regimen_iva: 'RESPONSABLE' | 'NO_RESPONSABLE';
  es_gran_contribuyente: boolean;
  es_autorretenedor: boolean;
  fuente: 'PDF_RUT_DIAN' | 'API_EXTERNA';
}

@Injectable()
export class RutParserService {
  constructor(private readonly configService: ConfigService) {}

  /**
   * Extrae los campos tributarios de un archivo PDF oficial del RUT (Formulario 001 DIAN).
   */
  async parsearPdfRut(buffer: Buffer): Promise<DatosRutExtraidos> {
    if (!buffer || buffer.length === 0) {
      throw new BadRequestException('El archivo PDF del RUT está vacío.');
    }

    let texto = '';
    try {
      const { PDFParse } = await import('pdf-parse');
      const parser = new PDFParse({ data: buffer });
      const result = await parser.getText();
      texto = result?.text || '';
      await parser.destroy?.();
    } catch (err: any) {
      throw new BadRequestException(
        `No fue posible leer el PDF del RUT: ${err?.message || 'formato inválido'}`,
      );
    }

    if (!texto.trim()) {
      throw new BadRequestException(
        'El PDF no contiene texto extraíble (si es escaneado en imagen, usa un RUT PDF digital descargado de la DIAN).',
      );
    }

    return this.parsearTextoRutDian(texto);
  }

  /**
   * Parsea texto extraído de un RUT oficial DIAN (soporta dígitos espaciados por casillas).
   */
  parsearTextoRutDian(texto: string): DatosRutExtraidos {
    const limpio = texto.replace(/\r/g, '');
    const lineas = limpio
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    // 1. NIT y DV (Casilla 5 y 6): soporta "9 0 0 1 2 3 4 5 6  7" o "900.123.456-7"
    let numeroIdentificacion = '';
    let dv: number | undefined;

    const matchNitConDv = limpio.match(
      /(?:5\.\s*N[úu]mero de Identificaci[óo]n Tributaria[^\n]*\n\s*)(\d(?:[^\S\n]?\d){5,10})(?:[^\S\n]{2,}|-)(\d)\b/i,
    );
    const matchNitSinDv = !matchNitConDv
      ? limpio.match(
          /(?:5\.\s*N[úu]mero de Identificaci[óo]n Tributaria[^\n]*\n\s*)(\d(?:[^\S\n]?\d){5,10})/i,
        )
      : null;
    const matchNitEspaciado = matchNitConDv || matchNitSinDv;
    if (matchNitEspaciado) {
      const digitos = matchNitEspaciado[1].replace(/\s+/g, '');
      if (digitos.length >= 6 && digitos.length <= 12) {
        numeroIdentificacion = digitos;
        if (matchNitConDv && matchNitConDv[2] !== undefined) {
          dv = Number(matchNitConDv[2]);
        }
      }
    }

    if (!numeroIdentificacion) {
      const matchNitSimple = limpio.match(/\b(\d{3}\.?\d{3}\.?\d{3,4})-?(\d)?\b/);
      if (matchNitSimple) {
        numeroIdentificacion = matchNitSimple[1].replace(/\./g, '');
        if (matchNitSimple[2] !== undefined) dv = Number(matchNitSimple[2]);
      }
    }

    if (!numeroIdentificacion) {
      throw new BadRequestException(
        'No se pudo identificar el número de NIT/Cédula dentro del PDF del RUT.',
      );
    }

    // 2. Tipo de persona (Casilla 24)
    const esNatural =
      /persona\s+natural/i.test(limpio) && !/1\.\s*persona\s+jur[íi]dica/i.test(limpio);
    const tipoPersona: 'NATURAL' | 'JURIDICA' = esNatural ? 'NATURAL' : 'JURIDICA';

    // 3. Razón social (Casilla 35) o Nombres y Apellidos (Casillas 31-34)
    let razonSocial = '';
    let primerApellido = '';
    let segundoApellido = '';
    let primerNombre = '';
    let otrosNombres = '';

    const matchRazon = limpio.match(
      /35\.\s*Raz[óo]n social\s*\n([^\n]+)/i,
    );
    if (matchRazon) {
      razonSocial = matchRazon[1].replace(/\s{2,}/g, ' ').trim();
    }

    if (tipoPersona === 'NATURAL' && !razonSocial) {
      const m31 = limpio.match(/31\.\s*Primer apellido\s*\n([^\n]+)/i);
      const m32 = limpio.match(/32\.\s*Segundo apellido\s*\n([^\n]+)/i);
      const m33 = limpio.match(/33\.\s*Primer nombre\s*\n([^\n]+)/i);
      const m34 = limpio.match(/34\.\s*Otros nombres\s*\n([^\n]+)/i);
      primerApellido = m31?.[1]?.trim() || '';
      segundoApellido = m32?.[1]?.trim() || '';
      primerNombre = m33?.[1]?.trim() || '';
      otrosNombres = m34?.[1]?.trim() || '';
    }

    const nombreNatural = [primerNombre, otrosNombres, primerApellido, segundoApellido]
      .filter(Boolean)
      .join(' ');
    const nombreCompleto =
      razonSocial ||
      nombreNatural ||
      lineas.find((l) => /S\.A\.S|SAS|LTDA|S\.A\./i.test(l)) ||
      `TERCERO ${numeroIdentificacion}`;

    // 4. Correo electrónico (Casilla 42)
    const matchEmail = limpio.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    const email = matchEmail ? matchEmail[0].toLowerCase() : undefined;

    // 5. Teléfono (Casilla 44 / 45)
    const matchTel = limpio.match(/(?:44\.\s*Tel[ée]fono\s*1|Tel[ée]fono)\s*[:\n]?\s*((?:\d\s*){7,10})/i);
    const telefono = matchTel ? matchTel[1].replace(/\s+/g, '') : undefined;

    // 6. Dirección (Casilla 41)
    const matchDir = limpio.match(/41\.\s*Direcci[óo]n principal\s*\n([^\n]+)/i);
    const direccion = matchDir ? matchDir[1].replace(/\s{2,}/g, ' ').trim() : undefined;

    // 7. Departamento y Ciudad (Casillas 39-40)
    const matchDepto = limpio.match(/39\.\s*Departamento\s*\n([^\n]+)/i);
    const matchCiudad = limpio.match(/40\.\s*Ciudad\/Municipio\s*\n([^\n]+)/i);

    // 8. Actividad Económica CIIU Principal (Casilla 46)
    const matchCiiu = limpio.match(/46\.\s*C[óo]digo[\s\S]{0,40}?(\d\s*\d\s*\d\s*\d)/i);
    const ciiu = matchCiiu ? matchCiiu[1].replace(/\s+/g, '') : undefined;

    // 9. Responsabilidades (Casilla 53)
    const bloqueResp =
      limpio.match(/53\.\s*C[óo]digo[\s\S]{0,400}/i)?.[0] || limpio;
    const codigosResp = Array.from(
      new Set((bloqueResp.match(/\b(0?[1-9]|[1-5][0-9]|O-\d{2})\b/g) || []).map((c) => c.trim())),
    );

    const esResponsableIva =
      codigosResp.includes('48') ||
      codigosResp.includes('O-48') ||
      /impuesto sobre las ventas\s*-\s*iva/i.test(limpio);
    const esGranContribuyente =
      codigosResp.includes('13') || /gran contribuyente/i.test(limpio);
    const esAutorretenedor =
      codigosResp.includes('15') || /autorretenedor/i.test(limpio);

    return {
      tipo_persona: tipoPersona,
      tipo_identificacion: 'NIT',
      numero_identificacion: numeroIdentificacion,
      digito_verificacion: dv,
      razon_social: razonSocial || undefined,
      primer_apellido: primerApellido || undefined,
      segundo_apellido: segundoApellido || undefined,
      primer_nombre: primerNombre || undefined,
      otros_nombres: otrosNombres || undefined,
      nombre_completo: nombreCompleto,
      direccion,
      email,
      telefono,
      departamento_nombre: matchDepto?.[1]?.trim(),
      ciudad_nombre: matchCiudad?.[1]?.trim(),
      actividad_economica_ciiu: ciiu,
      responsabilidades_fiscales: codigosResp.slice(0, 8).join(', ') || undefined,
      regimen_iva: esResponsableIva ? 'RESPONSABLE' : 'NO_RESPONSABLE',
      es_gran_contribuyente: esGranContribuyente,
      es_autorretenedor: esAutorretenedor,
      fuente: 'PDF_RUT_DIAN',
    };
  }

  /**
   * Conector configurable para consultar NIT en proveedor externo RUES/DIAN (Verifik, Dataico, Trébol).
   */
  async consultarExternoNit(nit: string): Promise<DatosRutExtraidos> {
    const nitLimpio = String(nit || '').replace(/\D/g, '');
    if (nitLimpio.length < 5) {
      throw new BadRequestException('El NIT debe tener al menos 5 dígitos numéricos.');
    }

    const apiUrl = this.configService.get<string>('DIAN_LOOKUP_API_URL');
    const apiToken = this.configService.get<string>('DIAN_LOOKUP_API_TOKEN');

    if (!apiUrl || !apiToken) {
      throw new BadRequestException(
        'Consulta externa RUES/DIAN no configurada (faltan DIAN_LOOKUP_API_URL y DIAN_LOOKUP_API_TOKEN en .env). Usa el botón "Importar PDF del RUT" de forma gratuita.',
      );
    }

    const url = apiUrl.includes('{nit}') ? apiUrl.replace('{nit}', nitLimpio) : `${apiUrl}?nit=${nitLimpio}`;
    const resp = await fetch(url, {
      headers: {
        Authorization: `Bearer ${apiToken}`,
        Accept: 'application/json',
      },
    });

    if (!resp.ok) {
      throw new BadRequestException(`El proveedor externo respondió ${resp.status} al consultar el NIT ${nitLimpio}.`);
    }

    const data: any = await resp.json();
    const payload = data?.data || data;

    return {
      tipo_persona: payload.tipo_persona === 'NATURAL' ? 'NATURAL' : 'JURIDICA',
      tipo_identificacion: 'NIT',
      numero_identificacion: nitLimpio,
      digito_verificacion: payload.dv !== undefined ? Number(payload.dv) : undefined,
      razon_social: payload.razon_social || payload.nombre,
      nombre_completo: payload.razon_social || payload.nombre || `TERCERO ${nitLimpio}`,
      direccion: payload.direccion,
      email: payload.email || payload.correo,
      telefono: payload.telefono,
      ciudad_nombre: payload.municipio || payload.ciudad,
      departamento_nombre: payload.departamento,
      actividad_economica_ciiu: payload.ciiu || payload.actividad_economica_ciiu,
      responsabilidades_fiscales: Array.isArray(payload.responsabilidades)
        ? payload.responsabilidades.join(', ')
        : payload.responsabilidades_fiscales,
      regimen_iva:
        String(payload.regimen_iva || '').toUpperCase().includes('NO')
          ? 'NO_RESPONSABLE'
          : 'RESPONSABLE',
      es_gran_contribuyente: Boolean(payload.es_gran_contribuyente),
      es_autorretenedor: Boolean(payload.es_autorretenedor),
      fuente: 'API_EXTERNA',
    };
  }
}
