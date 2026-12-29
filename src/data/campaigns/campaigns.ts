export interface Campaign {
  id: string
  title: string
  sector: string
  description: string
  missionIds: string[]
}

/**
 * Campañas disponibles. Las campañas 2 a 6 (switching avanzado, routing, subnetting,
 * servicios e incidencias integradas) se añadirán en las siguientes fases.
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
]

/** Orden global de misiones. */
export const missionOrder: string[] = campaigns.flatMap((c) => c.missionIds)
