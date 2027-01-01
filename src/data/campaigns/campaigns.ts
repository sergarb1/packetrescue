export interface Campaign {
  id: string
  title: string
  sector: string
  description: string
  missionIds: string[]
}

/**
 * Campañas disponibles: oficina básica, switching avanzado, routing avanzado,
 * servicios de red e incidencias integradas.
 */
export const campaigns: Campaign[] = [
  {
    id: 'campaign-01',
    title: 'Campaña 1 · Oficina básica',
    sector: 'Oficina',
    description: 'Interfaces, direccionamiento IPv4, máscaras, puerta de enlace, IP duplicada, VLAN de acceso, DNS, rutas estáticas, ruta por defecto, trunks, OSPF, NAT/PAT, ACL, HSRP, cableado, Wi-Fi (SSID, seguridad, canal, cobertura e interferencia), STP, EtherChannel, stacking, DHCP y NTP.',
    missionIds: [
      '100', '101', '102', '103', '104', '105', '106', '107', '108', '109',
      '110', '111', '112', '113', '114', '115', '116', '117', '118', '119',
      '120', '121', '122', '123', '124', '125', '126', '127', '128', '129', '130',
    ],
  },
  {
    id: 'campaign-02',
    title: 'Campaña 2 · Switching avanzado',
    sector: 'Switching',
    description: 'EtherChannel incompleto, VLANs permitidas en trunks entre switches y desajuste de VLAN nativa.',
    missionIds: ['201', '202', '203'],
  },
  {
    id: 'campaign-03',
    title: 'Campaña 3 · Routing avanzado',
    sector: 'Routing',
    description: 'Ruta de retorno ausente, siguiente salto inalcanzable y routers OSPF en áreas distintas.',
    missionIds: ['301', '302', '303'],
  },
  {
    id: 'campaign-04',
    title: 'Campaña 4 · Servicios web',
    sector: 'Servicios',
    description: 'Servicio web detenido e interfaz del servidor web desactivada; diagnósticos HTTP.',
    missionIds: ['401', '402'],
  },
  {
    id: 'campaign-05',
    title: 'Campaña 5 · Servicios combinados',
    sector: 'Servicios',
    description: 'DHCP detenido con DNS incorrecto, y NTP mal configurado con servicio web detenido.',
    missionIds: ['501', '502'],
  },
  {
    id: 'campaign-06',
    title: 'Campaña 6 · Incidencias integradas',
    sector: 'Integración',
    description: 'Incidencias que combinan VLAN, rutas, Wi-Fi, DNS y servicios web en un mismo ticket.',
    missionIds: ['601', '602', '603'],
  },
]

/** Orden global de misiones. */
export const missionOrder: string[] = campaigns.flatMap((c) => c.missionIds)
