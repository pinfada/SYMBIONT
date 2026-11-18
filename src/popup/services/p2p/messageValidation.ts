// src/popup/services/p2p/messageValidation.ts
//
// Validation des messages P2P : tout ce qui arrive d'un pair distant (ou du
// serveur de signaling) est une entrée NON FIABLE. Ce module borne, filtre et
// rate-limite avant que P2PService ne touche à l'état de l'organisme.
//
// Module pur (aucune dépendance chrome/WebRTC) pour rester testable.

import { P2P_CONFIG } from '@/config/p2p.config';

/** Types de messages acceptés sur le canal de données pair-à-pair. */
export const PEER_MESSAGE_TYPES = [
  'organism_update',
  'energy_share',
  'consciousness_sync',
  'mutation_exchange',
  'chat',
  'discovery',
  'key_exchange',
] as const;

export type PeerMessageType = (typeof PEER_MESSAGE_TYPES)[number];

export interface ValidatedPeerMessage {
  type: PeerMessageType;
  from: string;
  to?: string;
  data: unknown;
  timestamp: number;
  encrypted?: boolean;
}

export const MAX_CHAT_LENGTH = 2000;
const MAX_PEER_ID_LENGTH = 64;

/** Profil public minimal diffusé au serveur de signaling (jamais l'ADN/traits). */
export interface AnnounceProfile {
  name: string;
  generation: number;
  energy: number;
  consciousness: number;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/**
 * Parse et valide un message brut reçu d'un pair. Retourne `null` si le
 * message est illisible, trop gros, de type inconnu ou mal formé.
 * Le texte de chat est tronqué à MAX_CHAT_LENGTH (jamais rejeté pour ça).
 */
export function parsePeerMessage(
  raw: string,
  maxSize: number = P2P_CONFIG.LIMITS.MAX_MESSAGE_SIZE,
): ValidatedPeerMessage | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > maxSize) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;

  const msg = parsed as Record<string, unknown>;
  if (!PEER_MESSAGE_TYPES.includes(msg.type as PeerMessageType)) return null;
  if (typeof msg.from !== 'string' || msg.from.length === 0 || msg.from.length > MAX_PEER_ID_LENGTH)
    return null;
  if (typeof msg.timestamp !== 'number' || !Number.isFinite(msg.timestamp)) return null;

  const result: ValidatedPeerMessage = {
    type: msg.type as PeerMessageType,
    from: msg.from,
    data: msg.data,
    timestamp: msg.timestamp,
    ...(typeof msg.to === 'string' ? { to: msg.to } : {}),
    ...(msg.encrypted === true ? { encrypted: true } : {}),
  };

  // Bornes spécifiques par type (uniquement sur les messages non chiffrés :
  // les messages chiffrés sont re-validés après déchiffrement par l'appelant).
  if (result.type === 'chat' && result.encrypted !== true) {
    const text = (result.data as { text?: unknown } | undefined)?.text;
    if (typeof text !== 'string') return null;
    result.data = { text: text.slice(0, MAX_CHAT_LENGTH) };
  }

  return result;
}

/** Borne le montant d'un partage d'énergie reçu : [0, 0.5], défaut 0.1. */
export function clampShareAmount(amount: unknown): number {
  const n = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0.1;
  return clamp(n, 0, 0.5);
}

/** Borne une valeur de conscience distante dans [0, 1]. */
export function clampConsciousness(value: unknown): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : 0.5;
  return clamp(n, 0, 1);
}

/**
 * Réduit l'organisme local au profil public minimal diffusé en clair au
 * serveur de signaling. L'ADN, les traits et les métadonnées restent sur le
 * poste — ils ne transitent que par le canal pair-à-pair chiffré (DTLS+E2E).
 */
export function sanitizeAnnounceProfile(organism: unknown): AnnounceProfile {
  const source = (typeof organism === 'object' && organism !== null ? organism : {}) as Record<
    string,
    unknown
  >;
  const name = typeof source.name === 'string' && source.name ? source.name.slice(0, 32) : 'Organisme';
  const generation =
    typeof source.generation === 'number' && Number.isFinite(source.generation)
      ? clamp(Math.round(source.generation), 1, 100)
      : 1;
  const energy =
    typeof source.energy === 'number' && Number.isFinite(source.energy)
      ? Math.round(clamp(source.energy, 0, 1) * 100) / 100
      : 0.5;
  const consciousness =
    typeof source.consciousness === 'number' && Number.isFinite(source.consciousness)
      ? Math.round(clamp(source.consciousness, 0, 1) * 100) / 100
      : 0.5;
  return { name, generation, energy, consciousness };
}

/** Budgets par minute et par pair pour les messages qui modifient l'organisme. */
const RATE_BUDGETS: Partial<Record<PeerMessageType, number>> = {
  energy_share: 3,
  mutation_exchange: 1,
  consciousness_sync: 6,
  chat: 30,
  organism_update: 12,
};

const RATE_WINDOW_MS = 60_000;

/**
 * Fenêtre glissante par (pair, type). Les types sans budget déclaré passent
 * toujours (key_exchange, discovery). L'horloge est injectable pour les tests.
 */
export class PeerRateLimiter {
  private hits: Map<string, number[]> = new Map();

  constructor(private readonly now: () => number = () => Date.now()) {}

  allow(peerId: string, type: PeerMessageType): boolean {
    const budget = RATE_BUDGETS[type];
    if (budget === undefined) return true;

    const key = `${peerId}:${type}`;
    const current = this.now();
    const windowStart = current - RATE_WINDOW_MS;
    const recent = (this.hits.get(key) ?? []).filter((t) => t > windowStart);

    if (recent.length >= budget) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(current);
    this.hits.set(key, recent);
    return true;
  }

  /** Oublie l'historique d'un pair (déconnexion). */
  forget(peerId: string): void {
    for (const key of this.hits.keys()) {
      if (key.startsWith(`${peerId}:`)) this.hits.delete(key);
    }
  }
}
