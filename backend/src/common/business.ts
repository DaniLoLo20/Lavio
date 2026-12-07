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
  if (type === 'PAPELERIA') {
    return [
      { name: 'Cuaderno profesional', description: 'Cuaderno de 100 hojas tamaño carta', price: 35, requiresVehicle: false },
      { name: 'Pluma BIC azul', description: 'Pluma de tinta azul', price: 8, requiresVehicle: false },
      { name: 'Folder carta', description: 'Folder de cartulina tamaño carta', price: 12, requiresVehicle: false },
      { name: 'Resma de papel', description: '500 hojas de papel bond 75 g', price: 120, requiresVehicle: false },
      { name: 'Pliego de cartulina', description: 'Cartulina de colores 50×65 cm', price: 15, requiresVehicle: false },
    ];
  }
  if (type === 'TIME') {
    return [
      { name: 'Renta por hora', description: 'Servicio general por tiempo', price: 20, requiresVehicle: false },
    ];
  }
  return [
    { name: 'Lavado Básico', description: 'Exterior y enjuague', price: 120 },
    { name: 'Lavado Premium', description: 'Exterior, interior y llantas', price: 220 },
    { name: 'Aspirado', description: 'Aspirado completo interior', price: 60 },
  ];
}
