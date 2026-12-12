import { Building2, Receipt, Package, Truck } from 'lucide-react';

// Cifras de las pantallas: ejemplos ilustrativos, la portada los rotula como tales.
export const CORE_ROLES = [
  {
    id: 'gerencia',
    title: 'Gerencia',
    line: 'amber',
    icon: Building2,
    badge: 'Vista Ejecutiva',
    description: 'Supervisa ingresos, alertas de inventario y actividad diaria del equipo desde un resumen claro.',
    stops: ['Ventas del día', 'Cierre aprobado'],
    screenPreview: {
      header: 'Resumen del día',
      metric: '$4,820',
      metricLabel: 'Ventas conciliadas',
      rows: [
        { label: 'Caja turno mañana', status: 'Cerrada OK' },
        { label: 'Despachos entregados', status: '14 / 16' }
      ]
    },
    permissions: ['Indicadores consolidados', 'Permisos por colaborador', 'Auditoría de cambios']
  },
  {
    id: 'caja',
    title: 'Caja',
    line: 'green',
    icon: Receipt,
    badge: 'Cobros & Turno',
    description: 'Registra pagos en efectivo o transferencia, emite comprobantes y realiza cierres exactos al finalizar el turno.',
    stops: ['Cobro registrado', 'Turno cuadrado'],
    screenPreview: {
      header: 'Turno activo · Ventanilla 1',
      metric: '$1,390',
      metricLabel: 'En caja conciliada',
      rows: [
        { label: 'Efectivo declarado', status: 'Cuadrado' },
        { label: 'Yape / Transferencias', status: 'Verificado' }
      ]
    },
    permissions: ['Apertura y arqueo diario', 'Boletas y recibos rápidos', 'Registro de anulaciones']
  },
  {
    id: 'almacen',
    title: 'Almacén',
    line: 'blue',
    icon: Package,
    badge: 'Stock Real',
    description: 'Controla entradas de proveedores, salidas por pedido y alertas tempranas antes de quedarte sin mercadería.',
    stops: ['Stock reservado', 'Alerta de reposición'],
    screenPreview: {
      header: 'Control de inventario',
      metric: '3 alertas',
      metricLabel: 'Productos por reponer',
      rows: [
        { label: 'Ingreso proveedor #042', status: '+240 unid.' },
        { label: 'Stock físico vs digital', status: 'Sin merma' }
      ]
    },
    permissions: ['Entradas y salidas claras', 'Alertas de reposición', 'Trazabilidad por lote']
  },
  {
    id: 'despacho',
    title: 'Despacho',
    line: 'magenta',
    icon: Truck,
    badge: 'Rutas & Entregas',
    description: 'Organiza salidas por reparto o zona y confirma cada entrega con foto o firma desde el celular del repartidor.',
    stops: ['Ruta asignada', 'Entrega con foto'],
    screenPreview: {
      header: 'Ruta activa · Zona Sur',
      metric: '92%',
      metricLabel: 'Entregas completadas',
      rows: [
        { label: 'Pedido #189 · Bodega Sol', status: 'Entregado' },
        { label: 'Pedido #190 · Comercial Luz', status: 'En camino' }
      ]
    },
    permissions: ['Hojas de ruta por unidad', 'Confirmación de recepción', 'Cobro contraentrega']
  }
];
