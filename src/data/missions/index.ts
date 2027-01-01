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
import defaultRoute from './campaign-01/111-default-route.json'
import portAccessInsteadTrunk from './campaign-01/112-port-access-instead-trunk.json'
import subinterfaceDown from './campaign-01/113-subinterface-down.json'
import wrongDnsServer from './campaign-01/114-wrong-dns-server.json'
import ipOtherSubnet from './campaign-01/115-ip-other-subnet.json'
import ospfDisabled from './campaign-01/116-ospf-disabled.json'
import natDisabled from './campaign-01/117-nat-disabled.json'
import aclBlocksGuests from './campaign-01/118-acl-blocks-guests.json'
import hsrpWrongVirtualIp from './campaign-01/119-hsrp-wrong-virtual-ip.json'
import cableUnplugged from './campaign-01/120-cable-unplugged.json'
import wifiWrongSsid from './campaign-01/121-wifi-wrong-ssid.json'
import stpBlockedPort from './campaign-01/122-stp-blocked-port.json'
import dhcpServiceDown from './campaign-01/123-dhcp-service-down.json'
import ntpWrongServer from './campaign-01/124-ntp-wrong-server.json'
import etherChannelMismatch from './campaign-01/125-etherchannel-mismatch.json'
import stackDisabled from './campaign-01/126-stack-disabled.json'
import wifiSecurityMismatch from './campaign-01/127-wifi-security-mismatch.json'
import wifiWrongChannel from './campaign-01/128-wifi-wrong-channel.json'
import wifiOutOfCoverage from './campaign-01/129-wifi-out-of-coverage.json'
import wifiInterference from './campaign-01/130-wifi-interference.json'
import etherChannelMissingMember from './campaign-02/201-etherchannel-missing-member.json'
import trunkMissingVlan from './campaign-02/202-trunk-missing-vlan-between-switches.json'
import trunkNativeVlan from './campaign-02/203-trunk-native-vlan-mismatch.json'
import missingReturnRoute from './campaign-03/301-missing-return-route.json'
import unreachableNextHop from './campaign-03/302-unreachable-next-hop.json'
import ospfAreaMismatch from './campaign-03/303-ospf-area-mismatch.json'
import webServiceDown from './campaign-04/401-web-service-down.json'
import webServerInterfaceDown from './campaign-04/402-web-server-interface-down.json'
import dhcpDownWrongDns from './campaign-05/501-dhcp-down-and-wrong-dns.json'
import ntpWrongWebDown from './campaign-05/502-ntp-wrong-and-web-down.json'
import vlanWrongWebDown from './campaign-06/601-vlan-wrong-and-web-down.json'
import missingRouteWrongDns from './campaign-06/602-missing-route-and-wrong-dns.json'
import wifiSecurityWrongDns from './campaign-06/603-wifi-security-mismatch-and-wrong-dns.json'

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
  defaultRoute as unknown as Mission,
  portAccessInsteadTrunk as unknown as Mission,
  subinterfaceDown as unknown as Mission,
  wrongDnsServer as unknown as Mission,
  ipOtherSubnet as unknown as Mission,
  ospfDisabled as unknown as Mission,
  natDisabled as unknown as Mission,
  aclBlocksGuests as unknown as Mission,
  hsrpWrongVirtualIp as unknown as Mission,
  cableUnplugged as unknown as Mission,
  wifiWrongSsid as unknown as Mission,
  stpBlockedPort as unknown as Mission,
  dhcpServiceDown as unknown as Mission,
  ntpWrongServer as unknown as Mission,
  etherChannelMismatch as unknown as Mission,
  stackDisabled as unknown as Mission,
  wifiSecurityMismatch as unknown as Mission,
  wifiWrongChannel as unknown as Mission,
  wifiOutOfCoverage as unknown as Mission,
  wifiInterference as unknown as Mission,
  etherChannelMissingMember as unknown as Mission,
  trunkMissingVlan as unknown as Mission,
  trunkNativeVlan as unknown as Mission,
  missingReturnRoute as unknown as Mission,
  unreachableNextHop as unknown as Mission,
  ospfAreaMismatch as unknown as Mission,
  webServiceDown as unknown as Mission,
  webServerInterfaceDown as unknown as Mission,
  dhcpDownWrongDns as unknown as Mission,
  ntpWrongWebDown as unknown as Mission,
  vlanWrongWebDown as unknown as Mission,
  missingRouteWrongDns as unknown as Mission,
  wifiSecurityWrongDns as unknown as Mission,
]

export const missions: Mission[] = rawMissions

export function getMission(id: string): Mission | undefined {
  return missions.find((m) => m.id === id)
}
