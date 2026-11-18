// src/popup/services/p2p/p2pCrypto.ts
//
// Chiffrement hybride pour la messagerie P2P : AES-256-GCM pour les données
// (taille illimitée, authentifié), RSA-OAEP-2048 pour transporter la clé AES.
//
// Remplace le chiffrement RSA direct qui plafonnait à ~190 octets et
// retombait silencieusement en clair au-delà. Ici, AUCUN repli en clair :
// toute erreur de chiffrement/déchiffrement lève — c'est à l'appelant de
// décider quoi faire d'un message qui ne peut pas être protégé.
//
// Module pur (pas de singleton, pas de storage) pour rester testable avec le
// WebCrypto de Node.

/** Version du format d'enveloppe — à incrémenter si le schéma change. */
const ENVELOPE_VERSION = 1;
const ENVELOPE_ALG = 'RSA-OAEP-256+A256GCM';

const RSA_PARAMS: RsaHashedKeyGenParams = {
  name: 'RSA-OAEP',
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
  hash: 'SHA-256',
};

const AES_PARAMS = { name: 'AES-GCM', length: 256 } as const;
const GCM_IV_BYTES = 12;

interface EncryptedEnvelope {
  v: number;
  alg: string;
  /** Clé AES chiffrée avec la clé publique RSA du destinataire (base64). */
  key: string;
  /** Vecteur d'initialisation AES-GCM (base64). */
  iv: string;
  /** Données chiffrées AES-GCM (base64). */
  ct: string;
}

/** Base64 sans faire exploser la pile sur les gros tampons (pas de spread). */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CHUNK)));
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function generateEncryptionKeyPair(): Promise<CryptoKeyPair> {
  return crypto.subtle.generateKey(RSA_PARAMS, true, ['encrypt', 'decrypt']);
}

/** Exporte la clé publique au format SPKI base64 pour transmission. */
export async function exportPublicKey(publicKey: CryptoKey): Promise<string> {
  const spki = await crypto.subtle.exportKey('spki', publicKey);
  return bytesToBase64(new Uint8Array(spki));
}

/** Importe une clé publique SPKI base64 reçue d'un pair. Lève si invalide. */
export async function importPublicKey(spkiBase64: string): Promise<CryptoKey> {
  const bytes = base64ToBytes(spkiBase64);
  return crypto.subtle.importKey('spki', bytes, { name: 'RSA-OAEP', hash: 'SHA-256' }, true, [
    'encrypt',
  ]);
}

/**
 * Chiffre `plaintext` pour le détenteur de `peerPublicKey`.
 * Clé AES et IV frais à chaque message. Lève en cas d'échec — ne renvoie
 * JAMAIS le texte en clair.
 */
export async function hybridEncrypt(peerPublicKey: CryptoKey, plaintext: string): Promise<string> {
  const aesKey = await crypto.subtle.generateKey(AES_PARAMS, true, ['encrypt', 'decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(GCM_IV_BYTES));
  const data = new TextEncoder().encode(plaintext);

  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, data);
  const rawAesKey = await crypto.subtle.exportKey('raw', aesKey);
  const wrappedKey = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, peerPublicKey, rawAesKey);

  const envelope: EncryptedEnvelope = {
    v: ENVELOPE_VERSION,
    alg: ENVELOPE_ALG,
    key: bytesToBase64(new Uint8Array(wrappedKey)),
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(ciphertext)),
  };
  return JSON.stringify(envelope);
}

/** Reconnaît une enveloppe chiffrée produite par `hybridEncrypt`. */
export function isEncryptedEnvelope(raw: string): boolean {
  if (typeof raw !== 'string' || raw.length === 0 || raw[0] !== '{') return false;
  try {
    const parsed = JSON.parse(raw) as Partial<EncryptedEnvelope>;
    return (
      parsed.v === ENVELOPE_VERSION &&
      parsed.alg === ENVELOPE_ALG &&
      typeof parsed.key === 'string' &&
      typeof parsed.iv === 'string' &&
      typeof parsed.ct === 'string'
    );
  } catch {
    return false;
  }
}

/**
 * Déchiffre une enveloppe produite par `hybridEncrypt`. Lève si l'enveloppe
 * est invalide ou si la clé privée ne correspond pas — ne renvoie JAMAIS
 * l'entrée telle quelle.
 */
export async function hybridDecrypt(privateKey: CryptoKey, raw: string): Promise<string> {
  if (!isEncryptedEnvelope(raw)) {
    throw new Error('P2P: enveloppe chiffrée invalide ou format inconnu.');
  }
  const envelope = JSON.parse(raw) as EncryptedEnvelope;

  const rawAesKey = await crypto.subtle.decrypt(
    { name: 'RSA-OAEP' },
    privateKey,
    base64ToBytes(envelope.key),
  );
  const aesKey = await crypto.subtle.importKey('raw', rawAesKey, AES_PARAMS, false, ['decrypt']);
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(envelope.iv) },
    aesKey,
    base64ToBytes(envelope.ct),
  );
  return new TextDecoder().decode(plaintext);
}
