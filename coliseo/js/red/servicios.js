// Relevos públicos: solo presentan a los jugadores. Se usan varios a la vez, por si alguno no anda.
export const SERVICIOS = window.CO_RELEVOS || [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
  'wss://mqtt.eclipseprojects.io/mqtt',
];
