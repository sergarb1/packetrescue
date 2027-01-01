import type { Repair } from '@/schemas/mission-types'

/**
 * Lecciones cortas que se muestran al aplicar una reparación, para que el alumno
 * entienda la idea de red que acaba de practicar (estilo SQLab).
 */
export function lessonForRepair(repair: Repair): string {
  switch (repair.type) {
    case 'setIp':
      return 'Una IP de host no puede ser la dirección de red ni la de difusión, ni repetirse dentro de la misma red.'
    case 'setPrefix':
      return 'La máscara separa la parte de red de la de host: la puerta de enlace debe quedar dentro de esa subred.'
    case 'setGateway':
      return 'La puerta de enlace es la dirección de un router dentro de la misma subred que el equipo.'
    case 'setDns':
      return 'El DNS traduce nombres a direcciones IP: el cliente debe apuntar a un servidor DNS accesible que tenga el registro.'
    case 'setAdmin':
      return 'Una interfaz o puerto desactivado administrativamente no envía ni recibe tráfico, aunque el cable esté conectado.'
    case 'setAccessVlan':
      return 'Cada VLAN es un dominio de difusión independiente: el puerto de acceso debe estar en la VLAN del equipo.'
    case 'setPortMode':
      return 'Un enlace entre switches o hacia un router con subinterfaces necesita un trunk que transporte varias VLAN etiquetadas.'
    case 'setTrunkAllowed':
      return 'Un trunk solo deja pasar las VLAN que aparecen en su lista de VLANs permitidas.'
    case 'setNativeVlan':
      return 'Los dos extremos de un trunk deben usar la misma VLAN nativa: las tramas sin etiqueta se asignan a esa VLAN al entrar.'
    case 'addStaticRoute':
      return 'Un router solo reenvía a redes que conoce: la ruta estática indica red de destino, máscara y un siguiente salto alcanzable.'
    case 'removeStaticRoute':
      return 'Si una ruta estática ya no sirve o apunta al siguiente salto equivocado, el tráfico hacia esa red se pierde.'
    case 'setOspf':
      return 'OSPF es un protocolo de enrutamiento dinámico: routers vecinos del mismo área intercambian sus redes y se anuncian rutas automáticamente.'
    case 'setNat':
      return 'NAT traduce direcciones privadas a una dirección pública al salir, y deshace la traducción cuando vuelve la respuesta.'
    case 'setAcl':
      return 'Una ACL filtra el tráfico por interfaz y en un sentido. Las reglas se leen en orden y la primera que coincide decide.'
    case 'setHsrp':
      return 'HSRP da a dos routers una IP virtual común como puerta de enlace. El router activo responde por ella y el de respaldo toma el relevo.'
    case 'setLink':
      return 'Un cable caído o mal conectado deja el enlace en capa 1 sin servicio: sin enlace físico no hay tramas, aunque las IPs estén bien.'
    case 'setWifi':
      return 'En una red Wi-Fi el cliente debe asociarse al SSID correcto de la red corporativa para poder enviar tráfico a la LAN.'
    case 'setStp':
      return 'STP bloquea puertos para evitar bucles en enlaces redundantes. Un puerto bloqueado no reenvía tráfico hasta que pasa a forwarding.'
    case 'setService':
      return 'Los servicios de red (DHCP, DNS, NTP, web) deben estar activos en el servidor. Si el servicio está detenido, los clientes no reciben respuesta aunque el equipo sea alcanzable.'
    case 'setNtp':
      return 'NTP sincroniza el reloj del equipo con un servidor de hora. El cliente debe apuntar a un servidor NTP accesible que tenga el servicio activo.'
    case 'setWifiSecurity':
      return 'En una red Wi-Fi protegida, el cliente y el punto de acceso deben usar el mismo tipo de seguridad (WPA2 o WPA3). Si no coinciden, no se asocian.'
    case 'setWifiChannel':
      return 'En 2,4 GHz los canales que no se solapan son 1, 6 y 11. El cliente debe sintonizar el mismo canal que emite el punto de acceso para oírlo.'
    case 'setEtherChannel':
      return 'EtherChannel agrupa varios enlaces entre dos switches en un port-channel. Los dos extremos deben usar el mismo grupo en todos los miembros; si no, el port-channel se suspende.'
    case 'setStack':
      return 'El stacking une varios switches en una sola pila lógica mediante enlaces de stack. Un switch en modo autónomo no se integra en la pila ni reenvía por esos enlaces.'
    case 'setWifiPower':
      return 'La potencia Wi-Fi del cliente marca su alcance. Si el equipo está más lejos que su alcance, no oye al punto de acceso aunque el SSID, la seguridad y el canal coincidan.'
    case 'setApChannel':
      return 'Una red vecina en el mismo canal o en uno solapado interfiere y degrada el Wi-Fi. En 2,4 GHz conviene emitir en 1, 6 u 11, lejos de las redes vecinas.'
  }
}

export interface TheoryCard {
  title: string
  text: string
}

const THEORY: { match: RegExp; title: string; text: string }[] = [
  {
    match: /cableado|medios|enlace caído|capa física/i,
    title: 'Medios y cableado',
    text: 'Antes de cualquier configuración, el enlace físico debe existir y estar en buen estado. Un cable caído impide que las tramas salgan del equipo.',
  },
  {
    match: /interfaz|estado administrativo|capa 1/i,
    title: 'Interfaz de red',
    text: 'Antes de mirar IPs o rutas, comprueba que la interfaz del equipo y el puerto del switch estén activos. Una interfaz DOWN no envía ni recibe tramas.',
  },
  {
    match: /ipv4|direccionamiento|subred|máscara|dirección de red|dirección de difusión/i,
    title: 'IPv4 y máscara',
    text: 'La máscara divide la IP en parte de red y parte de host. La dirección de red y la de difusión no se asignan a equipos; los hosts usan direcciones intermedias.',
  },
  {
    match: /puerta de enlace|gateway|arp/i,
    title: 'Puerta de enlace y ARP',
    text: 'Para salir de su subred, el equipo pregunta por ARP la MAC de su puerta de enlace. Si esa dirección no existe o no responde, el paquete no sale.',
  },
  {
    match: /vlan|puerto de acceso|dominio de difusión/i,
    title: 'VLAN y acceso',
    text: 'Cada VLAN es un dominio de difusión independiente. Un puerto de acceso debe estar en la VLAN del departamento al que pertenece el equipo.',
  },
  {
    match: /trunk|802\.1q|router-on-a-stick/i,
    title: 'Trunks 802.1Q',
    text: 'Un trunk transporta varias VLAN con etiquetas 802.1Q. Solo deja pasar las VLAN incluidas en su lista de VLANs permitidas.',
  },
  {
    match: /web|http|servidor web|servicio web/i,
    title: 'Servicio web (HTTP)',
    text: 'Un servidor web atiende peticiones HTTP en su IP. Para cargar una web por nombre, el cliente necesita DNS, conectividad IP y el servicio web activo en el servidor.',
  },
  {
    match: /dhcp|concesión|servicio dhcp/i,
    title: 'DHCP',
    text: 'DHCP reparte dirección IP, máscara, puerta de enlace y DNS a los clientes que lo piden. El cliente no tiene IP válida hasta que un servidor DHCP de su misma red local le concede una.',
  },
  {
    match: /ntp|sincronización horaria|servidor de hora/i,
    title: 'NTP',
    text: 'NTP sincroniza el reloj del equipo con un servidor de hora. El cliente debe apuntar a un servidor NTP accesible y con el servicio activo.',
  },
  {
    match: /dns|resolución de nombres|servidor dns/i,
    title: 'DNS',
    text: 'El DNS traduce nombres a direcciones IP. El cliente debe tener configurado un servidor DNS accesible que contenga el registro del nombre.',
  },
  {
    match: /ospf|vecinos|áreas|enrutamiento dinámico/i,
    title: 'OSPF',
    text: 'OSPF es un protocolo de enrutamiento dinámico. Dos routers que comparten una subred y están en la misma área se hacen vecinos e intercambian las redes que conocen sin escribir rutas estáticas.',
  },
  {
    match: /nat|pat|traducción de direcciones/i,
    title: 'NAT y PAT',
    text: 'NAT traduce las direcciones privadas a una dirección pública cuando el tráfico sale a Internet. La traducción se guarda para devolver las respuestas al equipo interno correcto.',
  },
  {
    match: /acl|filtrado|seguridad/i,
    title: 'ACL',
    text: 'Una ACL es una lista ordenada de reglas permit o deny aplicada a una interfaz y a un sentido del tráfico. La primera regla que coincide decide y, si nada coincide, se deniega.',
  },
  {
    match: /seguridad wlan|wpa2|wpa3|seguridad wi-fi/i,
    title: 'Seguridad Wi-Fi (WPA2/WPA3)',
    text: 'Una red Wi-Fi protegida exige que el cliente use el mismo tipo de seguridad que el punto de acceso. Con WPA2 en un cliente y WPA3 en el punto de acceso no hay asociación.',
  },
  {
    match: /potencia wi-fi|cobertura|alcance|distancia/i,
    title: 'Cobertura y potencia Wi-Fi',
    text: 'La señal Wi-Fi se debilita con la distancia. El cliente debe tener potencia suficiente para alcanzar el punto de acceso: una potencia baja cubre pocos metros.',
  },
  {
    match: /interferencia|redes vecinas|solapamiento/i,
    title: 'Interferencias Wi-Fi',
    text: 'Una red vecina en el mismo canal o en uno solapado interfiere. En 2,4 GHz los canales 1, 6 y 11 no se solapan; el punto de acceso debe elegir uno libre.',
  },
  {
    match: /canal wi-fi|canal 2,4|canales wi-fi/i,
    title: 'Canales Wi-Fi',
    text: 'Un punto de acceso emite en un canal concreto (en 2,4 GHz los que no se solapan son 1, 6 y 11). Si el cliente está fijado a otro canal, no recibe la red.',
  },
  {
    match: /wi-fi|wifi|inalámbricas|ssid|802\.11/i,
    title: 'Redes inalámbricas',
    text: 'Un cliente Wi-Fi solo se comunica con la red si se asocia al SSID correcto. Un SSID equivocado es como estar conectado a otra red: no llega ni a la puerta de enlace.',
  },
  {
    match: /etherchannel|port-channel|agregación de enlaces/i,
    title: 'EtherChannel',
    text: 'EtherChannel agrupa varios enlaces entre dos switches en un solo port-channel. Los dos extremos deben configurar el mismo grupo en todos los miembros; si no coincide, el port-channel se suspende y no reenvía tráfico.',
  },
  {
    match: /stacking|pila de switches|apilamiento/i,
    title: 'Stacking',
    text: 'El stacking une varios switches en una sola pila lógica mediante enlaces de stack. Los miembros deben tener el stacking activado; si uno está en modo autónomo, el enlace de pila no reenvía tráfico.',
  },
  {
    match: /stp|spanning|bucle|alta disponibilidad|redundancia/i,
    title: 'STP y redundancia',
    text: 'STP evita bucles en enlaces redundantes bloqueando algunos puertos. Un puerto en estado blocking no reenvía tramas; debe pasar a forwarding para dar servicio.',
  },
  {
    match: /hsrp|alta disponibilidad|redundancia|ip virtual/i,
    title: 'HSRP',
    text: 'HSRP da a varios routers una IP virtual común que usan los equipos como puerta de enlace. El router activo (mayor prioridad) responde por ella y el de respaldo la asume si el activo falla.',
  },
  {
    match: /enrutamiento|rutas|siguiente salto|tabla de rutas/i,
    title: 'Rutas estáticas',
    text: 'Un router solo conoce de forma automática las redes conectadas a sus interfaces. Para llegar a una red remota necesita una ruta con red, máscara y siguiente salto alcanzable.',
  },
]

/** Devuelve tarjetas de teoría breves para los temas del currículo de la misión. */
export function theoryCards(topics: string[] | undefined): TheoryCard[] {
  const joined = (topics ?? []).join(' ')
  const cards: TheoryCard[] = []
  for (const entry of THEORY) {
    if (entry.match.test(joined)) cards.push({ title: entry.title, text: entry.text })
  }
  if (cards.length === 0) {
    cards.push({
      title: 'Método de diagnóstico',
      text: 'Ve de la capa más baja a la más alta: enlace, dirección IP, puerta de enlace, rutas y DNS. En cuanto un paso falle, ya sabes dónde mirar.',
    })
  }
  return cards.slice(0, 3)
}

const STARTER_TIPS: { match: RegExp; text: string }[] = [
  {
    match: /cableado|medios|enlace caído|capa física/i,
    text: 'Empieza por la capa 1: revisa que el cable del equipo hasta el switch siga conectado y activo.',
  },
  {
    match: /seguridad wlan|wpa2|wpa3|seguridad wi-fi/i,
    text: 'Compara la seguridad Wi-Fi del equipo (WPA2/WPA3) con la que anuncia el punto de acceso.',
  },
  {
    match: /potencia wi-fi|cobertura|alcance|distancia/i,
    text: 'Compara la distancia al punto de acceso con el alcance de la potencia Wi-Fi del equipo.',
  },
  {
    match: /interferencia|redes vecinas|solapamiento/i,
    text: 'Mira en qué canal emite el punto de acceso y si hay redes vecinas en ese canal o en uno solapado.',
  },
  {
    match: /canal wi-fi|canal 2,4|canales wi-fi/i,
    text: 'Mira en qué canal está fijado el equipo y en qué canal emite el punto de acceso.',
  },
  {
    match: /wi-fi|wifi|inalámbricas|ssid|802\.11/i,
    text: 'Mira a qué red Wi-Fi está asociado el equipo y compárala con el SSID de la red corporativa.',
  },
  {
    match: /etherchannel|port-channel|agregación de enlaces/i,
    text: 'Revisa el grupo EtherChannel de cada puerto en los dos switches: todos los miembros del port-channel deben usar el mismo grupo en ambos extremos.',
  },
  {
    match: /stacking|pila de switches|apilamiento/i,
    text: 'Comprueba el estado de stacking de los dos switches y el estado de su enlace de stack.',
  },
  {
    match: /web|http|servidor web|servicio web/i,
    text: 'Prueba la web por IP y por nombre, y mira en el servidor si el servicio web está activo.',
  },
  {
    match: /dhcp|concesión|servicio dhcp/i,
    text: 'Comprueba si el equipo tiene dirección IP o la pide por DHCP. Si no la recibe, revisa el servidor DHCP y su servicio.',
  },
  {
    match: /ntp|sincronización horaria|servidor de hora/i,
    text: 'Mira qué servidor NTP tiene configurado el equipo y si ese servidor es alcanzable y tiene el servicio activo.',
  },
  {
    match: /stp|spanning|bucle/i,
    text: 'Revisa el estado STP de los puertos del switch: un puerto en blocking no reenvía tráfico.',
  },
  {
    match: /ospf|vecinos|enrutamiento dinámico/i,
    text: 'Mira la tabla de rutas y los vecinos OSPF de cada router: un vecino que no llega a FULL explica que falten rutas aprendidas.',
  },
  {
    match: /nat|pat|traducción de direcciones/i,
    text: 'Sigue el recorrido del paquete y fíjate en la dirección de origen con la que sale el router hacia la red pública.',
  },
  {
    match: /acl|filtrado|seguridad/i,
    text: 'Si un equipo funciona dentro de su red pero no a través del router, revisa las ACL aplicadas a la interfaz por la que entra el tráfico.',
  },
  {
    match: /hsrp|alta disponibilidad|redundancia|ip virtual/i,
    text: 'Comprueba la IP virtual HSRP de cada router y cuál de ellos está activo para responder por la puerta de enlace.',
  },
  {
    match: /trunk|802\.1q|router-on-a-stick/i,
    text: 'Compara lo que funciona (una VLAN) con lo que no (otra VLAN) y revisa la configuración del enlace que las une.',
  },
  {
    match: /enrutamiento|rutas|siguiente salto|tabla de rutas/i,
    text: 'Ping al destino y sigue el recorrido del paquete: el router donde se detiene te dice qué ruta falta.',
  },
  {
    match: /dns|resolución de nombres/i,
    text: 'Prueba primero por IP y después por nombre: si la IP responde y el nombre no, el problema es el DNS.',
  },
  {
    match: /vlan|puerto de acceso/i,
    text: 'Si un PC no llega ni a su puerta de enlace, mira la capa 2: enlace, estado del puerto y VLAN de acceso.',
  },
  {
    match: /ipv4|direccionamiento|subred|máscara|puerta de enlace/i,
    text: 'Compara IP, máscara y puerta de enlace del equipo con las del router y el resto de la red. ¿Todo encaja en la misma subred?',
  },
  {
    match: /interfaz|estado administrativo|capa 1/i,
    text: 'Empieza por el diagnóstico más básico del equipo: mira si su interfaz está activa y si su configuración IP tiene sentido.',
  },
]

/** Pista de arranque sin penalización, basada en los temas de la misión. */
export function starterTip(topics: string[] | undefined): string {
  const joined = (topics ?? []).join(' ')
  for (const entry of STARTER_TIPS) {
    if (entry.match.test(joined)) return entry.text
  }
  return 'Ve de la capa más baja a la más alta y fíjate dónde se detiene el paquete en la topología.'
}
