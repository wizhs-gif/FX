import type { EventDefinition } from '../game/eventData';

export interface EventArt { src: string; placeholder: boolean }
// Replace each source with /assets/events/eNN.webp and set placeholder to false.
export const EVENT_ART: Record<EventDefinition['id'], EventArt> = {
  E01: { src: '/assets/events/e01.svg', placeholder: true },
  E02: { src: '/assets/events/e02.svg', placeholder: true },
  E03: { src: '/assets/events/e03.svg', placeholder: true },
  E04: { src: '/assets/events/e04.svg', placeholder: true },
  E05: { src: '/assets/events/e05.svg', placeholder: true },
  E06: { src: '/assets/events/e06.svg', placeholder: true },
  E07: { src: '/assets/events/e07.svg', placeholder: true },
  E08: { src: '/assets/events/e08.svg', placeholder: true },
  E09: { src: '/assets/events/e09.svg', placeholder: true },
  E10: { src: '/assets/events/e10.svg', placeholder: true },
  E11: { src: '/assets/events/e11.svg', placeholder: true },
  E12: { src: '/assets/events/e12.svg', placeholder: true },
  E13: { src: '/assets/events/e13.svg', placeholder: true },
  E14: { src: '/assets/events/e14.svg', placeholder: true },
  E15: { src: '/assets/events/e15.svg', placeholder: true },
  E16: { src: '/assets/events/e16.svg', placeholder: true },
  E17: { src: '/assets/events/e17.svg', placeholder: true },
  E18: { src: '/assets/events/e18.svg', placeholder: true },
};
