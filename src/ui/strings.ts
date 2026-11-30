import type { SupportedLanguage } from "../content/types";

export type UiStrings = {
  kicker: string;
  enter: string;
  loading: string;
  sceneLoading: string;
  sceneReady: string;
  sceneFallback: string;
  unauthorized: string;
  unavailable: string;
  retry: string;
  rsvpFormTitle: string;
  rsvpUnavailable: string;
  rsvpHappyNamed: string;
  rsvpHappyGeneric: string;
  rsvpDeclinedNamed: string;
  rsvpDeclinedGeneric: string;
  rsvpUnknown: string;
  rsvpListTitle: string;
  rsvpAddAnother: string;
  rsvpFallback: string;
  legalTrigger: string;
  legalHeading: string;
  legalClose: string;
  legalPoints: readonly string[];
  audioMute: string;
  audioUnmute: string;
};

export const UI_STRINGS = {
  es: {
    kicker: "Invitación de boda",
    enter: "Entrar",
    loading: "Preparando la invitación",
    sceneLoading: "Mejor experiencia en camino…",
    sceneReady: "Experiencia lista",
    sceneFallback: "Fondo clásico",
    unauthorized: "Este enlace no es válido",
    unavailable: "La invitación no está disponible",
    retry: "Reintentar",
    rsvpFormTitle: "Formulario de confirmación de asistencia",
    rsvpUnavailable: "El formulario de Tally no está disponible para {language}.",
    rsvpHappyNamed: "¡Qué alegría, {name}! Nos vemos en la boda. 🥂",
    rsvpHappyGeneric: "¡Qué alegría! Nos vemos en la boda. 🥂",
    rsvpDeclinedNamed: "Te echaremos de menos, {name}. Gracias por avisarnos. 🤍",
    rsvpDeclinedGeneric: "Te echaremos de menos. Gracias por avisarnos. 🤍",
    rsvpUnknown: "Gracias por responder. ✨",
    rsvpListTitle: "Nombres confirmados en esta sesión",
    rsvpAddAnother: "Añadir otra persona",
    rsvpFallback: "Abrir el formulario en Tally",
    legalTrigger: "Información legal",
    legalHeading: "Información legal",
    legalClose: "Cerrar",
    legalPoints: [
      "Este enlace es privado: contiene la clave de la invitación. No lo reenvíes; puede incluir datos bancarios para los regalos.",
      "Nosotros, la pareja, somos responsables de tus datos. Recibimos tu nombre y tus respuestas de confirmación a través de Tally, que los procesa por encargo nuestro.",
      "Solo los usamos para organizar la boda. No los usamos para nada más y no hacemos analítica.",
      "La invitación no guarda tus respuestas; solo recuerda los nombres confirmados en esta pestaña.",
      "Conservamos los datos hasta la boda. Después retiramos el formulario y eliminamos todos los datos.",
      "Puedes pedirnos acceso o eliminación de tus datos en cualquier momento. Si prefieres no usar Tally, contáctanos directamente.",
    ],
    audioMute: "Silenciar música",
    audioUnmute: "Activar música",
  },
  en: {
    kicker: "Wedding invitation",
    enter: "Enter",
    loading: "Preparing the invitation",
    sceneLoading: "Better experience on the way…",
    sceneReady: "Experience ready",
    sceneFallback: "Classic background",
    unauthorized: "This invitation link is not valid",
    unavailable: "The invitation is unavailable",
    retry: "Try again",
    rsvpFormTitle: "RSVP form",
    rsvpUnavailable: "The Tally form is not available for {language}.",
    rsvpHappyNamed: "We’re so happy, {name}! See you at the wedding. 🥂",
    rsvpHappyGeneric: "We’re so happy! See you at the wedding. 🥂",
    rsvpDeclinedNamed: "We’ll miss you, {name}. Thank you for letting us know. 🤍",
    rsvpDeclinedGeneric: "We’ll miss you. Thank you for letting us know. 🤍",
    rsvpUnknown: "Thank you for your response. ✨",
    rsvpListTitle: "Names confirmed in this session",
    rsvpAddAnother: "Add another person",
    rsvpFallback: "Open the form in Tally",
    legalTrigger: "Legal information",
    legalHeading: "Legal information",
    legalClose: "Close",
    legalPoints: [
      "This link is private: it contains the invitation key. Please do not forward it; it may include bank details for gifts.",
      "We, the couple, are responsible for your data. We receive your name and RSVP answers through Tally, which processes them on our behalf.",
      "We use them only to organize the wedding. We do not use them for anything else and we do not run analytics.",
      "The invitation does not store your answers; it only remembers the confirmed names in this tab.",
      "We keep the data until the wedding. Afterwards we remove the form and delete all the data.",
      "You can ask us to access or delete your data at any time. If you prefer not to use Tally, contact us directly.",
    ],
    audioMute: "Mute music",
    audioUnmute: "Unmute music",
  },
} as const satisfies Record<SupportedLanguage, UiStrings>;

export function getUiStrings(language: SupportedLanguage): UiStrings {
  return UI_STRINGS[language];
}

export function formatUiString(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
}
