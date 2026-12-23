import { missionSchema, type Mission } from '../../schemas/mission'
import gateway from './campaign-01/101-gateway.json'
import mask from './campaign-01/102-mask.json'
import vlan from './campaign-01/103-vlan.json'

/**
 * Índice de misiones. Cada misión vive en su propio archivo JSON dentro de
 * `src/data/missions/<campaña>/`. Al añadir misiones nuevas solo hay que importarlas aquí.
 */
const rawMissions: unknown[] = [gateway, mask, vlan]

export const missions: Mission[] = rawMissions.map((raw) => missionSchema.parse(raw))

export function getMission(id: string): Mission | undefined {
  return missions.find((m) => m.id === id)
}
