import { describe, it, expect, beforeEach } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { BadRequestException } from '@nestjs/common';
import { RutParserService } from './rut-parser.service.js';

describe('RutParserService (PDF RUT DIAN & Conector Externo)', () => {
  let service: RutParserService;

  beforeEach(() => {
    const configMock = { get: () => undefined } as unknown as ConfigService;
    service = new RutParserService(configMock);
  });

  it('debe extraer NIT espaciado, DV, razón social, dirección, email, CIIU y responsabilidades de Persona Jurídica', () => {
    const textoRut = `
      FORMULARIO 001 REGISTRO ÚNICO TRIBUTARIO DIAN
      5. Número de Identificación Tributaria (NIT)
      9 0 0 1 2 3 4 5 6   7
      24. Tipo de contribuyente
      1. Persona jurídica
      35. Razón social
      TECNOLOGIA AVANZADA COLOMBIA S.A.S.
      39. Departamento
      BOGOTA D.C.
      40. Ciudad/Municipio
      BOGOTA, D.C.
      41. Dirección principal
      CL 93 # 15 - 41 OF 302
      42. Correo electrónico
      facturacion@tecnoavanzada.co
      44. Teléfono 1
      6 0 1 7 4 5 8 8 9 9
      46. Código
      6 2 0 1
      53. Código
      48 - Impuesto sobre las ventas - IVA
      13 - Gran contribuyente
    `;

    const res = service.parsearTextoRutDian(textoRut);
    expect(res.numero_identificacion).toBe('900123456');
    expect(res.digito_verificacion).toBe(7);
    expect(res.tipo_persona).toBe('JURIDICA');
    expect(res.razon_social).toBe('TECNOLOGIA AVANZADA COLOMBIA S.A.S.');
    expect(res.email).toBe('facturacion@tecnoavanzada.co');
    expect(res.telefono).toBe('6017458899');
    expect(res.direccion).toBe('CL 93 # 15 - 41 OF 302');
    expect(res.actividad_economica_ciiu).toBe('6201');
    expect(res.regimen_iva).toBe('RESPONSABLE');
    expect(res.es_gran_contribuyente).toBe(true);
    expect(res.fuente).toBe('PDF_RUT_DIAN');
  });

  it('debe extraer nombres y apellidos de Persona Natural desde RUT DIAN', () => {
    const textoNatural = `
      5. Número de Identificación Tributaria (NIT)
      7 9 8 5 4 3 2 1   2
      24. Tipo de contribuyente
      2. Persona natural
      31. Primer apellido
      PEREZ
      32. Segundo apellido
      GOMEZ
      33. Primer nombre
      JUAN
      34. Otros nombres
      CARLOS
      42. Correo electrónico
      juan.perez@correo.co
    `;

    const res = service.parsearTextoRutDian(textoNatural);
    expect(res.tipo_persona).toBe('NATURAL');
    expect(res.numero_identificacion).toBe('79854321');
    expect(res.digito_verificacion).toBe(2);
    expect(res.nombre_completo).toBe('JUAN CARLOS PEREZ GOMEZ');
    expect(res.regimen_iva).toBe('NO_RESPONSABLE');
  });

  it('debe informar claramente si el conector externo RUES/DIAN no tiene variables en .env', async () => {
    await expect(service.consultarExternoNit('900123456')).rejects.toThrow(BadRequestException);
  });
});
