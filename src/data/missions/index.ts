import { missionSchema, type Mission } from '../../schemas/mission'
import interfaceDown from './campaign-01/100-interface-down.json'
import gateway from './campaign-01/101-gateway.json'
import mask from './campaign-01/102-mask.json'
import vlan from './campaign-01/103-vlan.json'
import dns from './campaign-01/104-dns.json'
import ipDuplicate from './campaign-01/105-ip-duplicate.json'
import switchPortDown from './campaign-01/106-switch-port-down.json'

/**
 * Índice de misiones. Cada misión vive en su propio archivo JSON dentro de
 * `src/data/missions/<campaña>/`. Al añadir misiones nuevas solo hay que importarlas aquí.
 */
const rawMissions: unknown[] = [interfaceDown, gateway, mask, vlan, dns, ipDuplicate, switchPortDown]

export const missions: Mission[] = rawMissions.map((raw) => missionSchema.parse(raw))

export function getMission(id: string): Mission | undefined {
  return missions.find((m) => m.id === id)
}
