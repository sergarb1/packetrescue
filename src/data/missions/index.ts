import type { Mission } from '../../schemas/mission-types'
import interfaceDown from './campaign-01/100-interface-down.json'
import gateway from './campaign-01/101-gateway.json'
import mask from './campaign-01/102-mask.json'
import vlan from './campaign-01/103-vlan.json'
import dns from './campaign-01/104-dns.json'
import ipDuplicate from './campaign-01/105-ip-duplicate.json'
import switchPortDown from './campaign-01/106-switch-port-down.json'
import networkAddress from './campaign-01/107-network-address.json'
import serverInterfaceDown from './campaign-01/108-server-interface-down.json'
import missingStaticRoute from './campaign-01/109-missing-static-route.json'
import trunkVlan from './campaign-01/110-trunk-vlan.json'

/**
 * Índice de misiones. Cada misión vive en su propio archivo JSON dentro de
 * `src/data/missions/<campaña>/`. Al añadir misiones nuevas solo hay que importarlas aquí.
 * La validación completa se hace en tiempo de desarrollo con `npm run validate:missions`
 * (scripts/validate-missions.ts) para no cargar Zod en el navegador.
 */
const rawMissions: Mission[] = [
  interfaceDown as unknown as Mission,
  gateway as unknown as Mission,
  mask as unknown as Mission,
  vlan as unknown as Mission,
  dns as unknown as Mission,
  ipDuplicate as unknown as Mission,
  switchPortDown as unknown as Mission,
  networkAddress as unknown as Mission,
  serverInterfaceDown as unknown as Mission,
  missingStaticRoute as unknown as Mission,
  trunkVlan as unknown as Mission,
]

export const missions: Mission[] = rawMissions

export function getMission(id: string): Mission | undefined {
  return missions.find((m) => m.id === id)
}
