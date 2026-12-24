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
    case 'addStaticRoute':
      return 'Un router solo reenvía a redes que conoce: la ruta estática indica red de destino, máscara y un siguiente salto alcanzable.'
    case 'removeStaticRoute':
      return 'Si una ruta estática ya no sirve o apunta al siguiente salto equivocado, el tráfico hacia esa red se pierde.'
  }
}

export interface TheoryCard {
  title: string
  text: string
}

const THEORY: { match: RegExp; title: string; text: string }[] = [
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
    match: /dns|resolución de nombres|servidor dns/i,
    title: 'DNS',
    text: 'El DNS traduce nombres a direcciones IP. El cliente debe tener configurado un servidor DNS accesible que contenga el registro del nombre.',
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
