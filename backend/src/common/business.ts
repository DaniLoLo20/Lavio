import { BusinessType, Prisma } from '@prisma/client';

/** Servicios con los que arranca una empresa nueva segun su giro (se pueden editar despues). */
export function defaultServicesFor(type: BusinessType): Prisma.ServiceCreateWithoutTenantInput[] {
  if (type === 'ESTACIONAMIENTO') {
    return [
      { name: 'Estacionamiento por hora', description: 'Cobro por fracción de 15 min, 10 min de tolerancia', price: 20, billing: 'TIME', fractionMinutes: 15, toleranceMinutes: 10, maxDaily: 180 },
      { name: 'Pensión por día', description: 'Tarifa fija por 24 h', price: 150 },
    ];
  }
  if (type === 'TALLER') {
    return [
      { name: 'Diagnóstico', description: 'Revisión general y escaneo', price: 350 },
      { name: 'Cambio de aceite', description: 'Aceite y filtro', price: 900 },
      { name: 'Afinación', description: 'Bujías, filtros y limpieza', price: 1800 },
    ];
  }
  return [
    { name: 'Lavado Básico', description: 'Exterior y enjuague', price: 120 },
    { name: 'Lavado Premium', description: 'Exterior, interior y llantas', price: 220 },
    { name: 'Aspirado', description: 'Aspirado completo interior', price: 60 },
  ];
}
