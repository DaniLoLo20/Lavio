import type { DocBlock, DocFull, PageSize } from './documents';

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function textBlock(
  content: string,
  x: number, y: number, w: number, h: number,
  opts: Partial<Omit<import('./documents').TextBlock, 'id' | 'type' | 'content' | 'x' | 'y' | 'w' | 'h'>> = {}
): DocBlock {
  return {
    id: uid(), type: 'text', x, y, w, h, content,
    fontSize: 12, align: 'left', bold: false, italic: false, underline: false,
    fontFamily: 'Arial', color: '#000000', lineHeight: 1.4,
    ...opts,
  };
}

// Medidas en mm para hoja carta (215.9 x 279.4)
// El canvas usa 1px = 1mm aprox. en zoom 100%

const TEMPLATES: { name: string; templateName: string; pageSize: PageSize; blocks: DocBlock[] }[] = [
  {
    name: 'Carta de recomendación laboral',
    templateName: 'recomendacion-laboral',
    pageSize: 'CARTA',
    blocks: [
      textBlock('<b>CARTA DE RECOMENDACIÓN</b>', 50, 20, 120, 12, { align: 'center', bold: true, fontSize: 16 }),
      textBlock('[Ciudad], [Fecha]', 140, 40, 60, 8, { align: 'right', fontSize: 11 }),
      textBlock('A quien corresponda:', 20, 60, 180, 8, { fontSize: 12 }),
      textBlock(
        'Por medio de la presente, me permito recomendar ampliamente al (la) C. <b>[NOMBRE COMPLETO]</b>, quien colaboró con nosotros como <b>[PUESTO]</b> durante el período comprendido del <b>[FECHA INICIO]</b> al <b>[FECHA FIN]</b>.',
        20, 76, 176, 24, { fontSize: 12 }
      ),
      textBlock(
        'Durante su estancia en nuestra empresa demostró ser una persona responsable, honesta y comprometida con su trabajo, cumpliendo satisfactoriamente con las tareas encomendadas.',
        20, 108, 176, 20, { fontSize: 12 }
      ),
      textBlock(
        'Se extiende la presente carta de recomendación a petición del interesado, para los usos que a él convengan.',
        20, 136, 176, 16, { fontSize: 12 }
      ),
      textBlock('Atentamente,', 20, 168, 80, 8, { fontSize: 12 }),
      textBlock('________________________\n[NOMBRE DEL FIRMANTE]\n[CARGO]\n[EMPRESA]\n[TELÉFONO]', 20, 190, 100, 40, { fontSize: 11 }),
    ],
  },
  {
    name: 'Carta de recomendación personal',
    templateName: 'recomendacion-personal',
    pageSize: 'CARTA',
    blocks: [
      textBlock('<b>CARTA DE RECOMENDACIÓN PERSONAL</b>', 30, 20, 160, 12, { align: 'center', bold: true, fontSize: 16 }),
      textBlock('[Ciudad], [Fecha]', 140, 40, 60, 8, { align: 'right', fontSize: 11 }),
      textBlock('A quien corresponda:', 20, 60, 180, 8, { fontSize: 12 }),
      textBlock(
        'El que suscribe, <b>[SU NOMBRE COMPLETO]</b>, con domicilio en <b>[SU DIRECCIÓN]</b>, por medio de la presente hace constar que conoce al (la) C. <b>[NOMBRE DEL RECOMENDADO]</b> desde hace <b>[AÑOS]</b> años.',
        20, 76, 176, 24, { fontSize: 12 }
      ),
      textBlock(
        'Durante el tiempo que lo (la) conozco, ha demostrado ser una persona de bien, responsable, honrada y de buenas costumbres, por lo que lo (la) recomiendo sin reserva alguna.',
        20, 108, 176, 20, { fontSize: 12 }
      ),
      textBlock(
        'Se expide la presente a petición del interesado para los fines que estime convenientes.',
        20, 136, 176, 12, { fontSize: 12 }
      ),
      textBlock('Atentamente,', 20, 162, 80, 8, { fontSize: 12 }),
      textBlock('________________________\n[SU NOMBRE]\n[TELÉFONO]\n[FECHA]', 20, 182, 100, 36, { fontSize: 11 }),
    ],
  },
  {
    name: 'Constancia de residencia',
    templateName: 'constancia-residencia',
    pageSize: 'CARTA',
    blocks: [
      textBlock('<b>CONSTANCIA DE RESIDENCIA</b>', 30, 20, 160, 12, { align: 'center', bold: true, fontSize: 16 }),
      textBlock('El que suscribe, <b>[NOMBRE DEL TESTIGO/AUTORIDAD]</b>, con domicilio en <b>[DIRECCIÓN]</b>, hace constar que:', 20, 50, 176, 20, { fontSize: 12 }),
      textBlock(
        'El (La) C. <b>[NOMBRE COMPLETO DEL RESIDENTE]</b>, radica en esta localidad en el domicilio ubicado en <b>[DIRECCIÓN COMPLETA]</b>, desde hace aproximadamente <b>[TIEMPO]</b>.',
        20, 80, 176, 24, { fontSize: 12 }
      ),
      textBlock(
        'Se expide la presente constancia a petición del interesado para los usos legales que a él convengan.',
        20, 116, 176, 16, { fontSize: 12 }
      ),
      textBlock('[Ciudad], a [Día] de [Mes] de [Año]', 20, 148, 176, 8, { align: 'center', fontSize: 12 }),
      textBlock('________________________\n[NOMBRE Y FIRMA]\n[CARGO O CALIDAD]', 58, 172, 100, 36, { align: 'center', fontSize: 11 }),
    ],
  },
  {
    name: 'Solicitud de empleo',
    templateName: 'solicitud-empleo',
    pageSize: 'CARTA',
    blocks: [
      textBlock('<b>SOLICITUD DE EMPLEO</b>', 30, 10, 160, 12, { align: 'center', bold: true, fontSize: 16 }),
      textBlock('<b>Datos personales</b>', 20, 32, 80, 8, { bold: true, fontSize: 13 }),
      textBlock('Nombre completo: ________________________________', 20, 46, 176, 8, { fontSize: 11 }),
      textBlock('Fecha de nacimiento: _____________ | CURP: _______________________', 20, 60, 176, 8, { fontSize: 11 }),
      textBlock('Dirección: ______________________________________________ | Tel: ______________', 20, 74, 176, 8, { fontSize: 11 }),
      textBlock('Email: ___________________________ | Estado civil: ______________', 20, 88, 176, 8, { fontSize: 11 }),
      textBlock('<b>Escolaridad</b>', 20, 106, 80, 8, { bold: true, fontSize: 13 }),
      textBlock('Último grado de estudios: ___________________________ | Institución: ___________________________', 20, 120, 176, 8, { fontSize: 11 }),
      textBlock('<b>Experiencia laboral</b>', 20, 138, 80, 8, { bold: true, fontSize: 13 }),
      textBlock('Empresa: ___________________________ | Puesto: _______________ | Período: _______________', 20, 152, 176, 8, { fontSize: 11 }),
      textBlock('Empresa: ___________________________ | Puesto: _______________ | Período: _______________', 20, 166, 176, 8, { fontSize: 11 }),
      textBlock('<b>Puesto solicitado</b>', 20, 184, 80, 8, { bold: true, fontSize: 13 }),
      textBlock('Puesto: ___________________________ | Sueldo esperado: $___________', 20, 198, 176, 8, { fontSize: 11 }),
      textBlock('Disponibilidad: ___________________________', 20, 212, 176, 8, { fontSize: 11 }),
      textBlock('________________________\nFirma del solicitante', 68, 240, 80, 20, { align: 'center', fontSize: 11 }),
    ],
  },
  {
    name: 'Hoja membretada en blanco',
    templateName: 'membretada-blanco',
    pageSize: 'CARTA',
    blocks: [
      textBlock('<b>[NOMBRE DEL NEGOCIO]</b>', 20, 10, 176, 10, { align: 'center', bold: true, fontSize: 18 }),
      textBlock('[Dirección] | Tel: [Teléfono] | [Email]', 20, 24, 176, 8, { align: 'center', fontSize: 10 }),
      textBlock('─'.repeat(80), 20, 36, 176, 4, { align: 'center', fontSize: 8 }),
      textBlock('', 20, 50, 176, 180, { fontSize: 12 }),
      textBlock('─'.repeat(80), 20, 254, 176, 4, { align: 'center', fontSize: 8 }),
      textBlock('[Nombre del negocio] | [Ciudad] | [Año]', 20, 262, 176, 8, { align: 'center', fontSize: 9 }),
    ],
  },
];

export default TEMPLATES;
