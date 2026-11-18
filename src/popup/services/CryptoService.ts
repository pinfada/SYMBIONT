// Service de cryptographie pour sécuriser les communications P2P.
//
// Chiffrement hybride AES-256-GCM + RSA-OAEP (voir p2p/p2pCrypto.ts) :
// l'ancien chiffrement RSA direct plafonnait à ~190 octets et retombait
// silencieusement en clair au-delà. Désormais : taille illimitée, et AUCUN
// repli en clair — encryptForPeer/decryptMessage lèvent en cas d'échec,
// l'appelant décide (et le choix de P2PService est de NE PAS envoyer).
import { logger } from '@shared/utils/secureLogger';
import {
  generateEncryptionKeyPair,
  exportPublicKey,
  importPublicKey,
  hybridEncrypt,
  hybridDecrypt,
} from './p2p/p2pCrypto';

export class CryptoService {
  private static instance: CryptoService;
  private keyPair: CryptoKeyPair | null = null;
  private keyPairPromise: Promise<CryptoKeyPair> | null = null;
  private peerPublicKeys: Map<string, CryptoKey> = new Map();

  private constructor() {
    void this.ensureKeyPair().catch((error) => {
      logger.error('Crypto: Erreur génération clés:', error);
    });
  }

  static getInstance(): CryptoService {
    if (!this.instance) {
      this.instance = new CryptoService();
    }
    return this.instance;
  }

  /**
   * Garantit une paire de clés unique (single-flight : plusieurs appels
   * concurrents partagent la même génération). Clés éphémères par session de
   * popup — l'identité persistante viendra avec un vrai magasin de clés.
   */
  private async ensureKeyPair(): Promise<CryptoKeyPair> {
    if (this.keyPair) return this.keyPair;
    if (!this.keyPairPromise) {
      this.keyPairPromise = generateEncryptionKeyPair().then((pair) => {
        this.keyPair = pair;
        logger.info('Crypto: Paire de clés générée avec succès');
        return pair;
      });
    }
    return this.keyPairPromise;
  }

  /** Exporte notre clé publique (SPKI base64) pour l'envoyer aux pairs. */
  async getPublicKeyString(): Promise<string> {
    const pair = await this.ensureKeyPair();
    return exportPublicKey(pair.publicKey);
  }

  /** Importe la clé publique d'un pair. Lève si la clé est invalide. */
  async importPeerPublicKey(peerId: string, publicKeyString: string): Promise<void> {
    try {
      const publicKey = await importPublicKey(publicKeyString);
      this.peerPublicKeys.set(peerId, publicKey);
      logger.info(`Crypto: Clé publique importée pour ${peerId}`);
    } catch (error) {
      logger.error(`Crypto: Erreur import clé pour ${peerId}:`, error);
      throw error instanceof Error ? error : new Error('Import de clé publique échoué.');
    }
  }

  /**
   * Chiffre un message pour un pair. Lève si la clé du pair est absente ou si
   * le chiffrement échoue — ne renvoie JAMAIS le texte en clair.
   */
  async encryptForPeer(peerId: string, message: string): Promise<string> {
    const peerPublicKey = this.peerPublicKeys.get(peerId);
    if (!peerPublicKey) {
      throw new Error(`Crypto: pas de clé publique pour ${peerId}.`);
    }
    return hybridEncrypt(peerPublicKey, message);
  }

  /**
   * Déchiffre un message reçu. Lève si l'enveloppe est invalide ou si la clé
   * ne correspond pas — ne renvoie JAMAIS l'entrée telle quelle.
   */
  async decryptMessage(encryptedMessage: string): Promise<string> {
    const pair = await this.ensureKeyPair();
    return hybridDecrypt(pair.privateKey, encryptedMessage);
  }

  // Générer un nom d'utilisateur anonyme mais unique
  generateAnonymousName(peerId: string): string {
    const adjectives = ['Mystique', 'Quantique', 'Cosmique', 'Éthéré', 'Cristallin',
                       'Lumineux', 'Symbiotique', 'Harmonique', 'Fractal', 'Stellaire'];
    const nouns = ['Organisme', 'Être', 'Entité', 'Conscience', 'Esprit',
                  'Neurone', 'Cellule', 'Symbiote', 'Noyau', 'Nexus'];

    // Utiliser l'ID pour générer un index consistant
    const hash = peerId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const adjIndex = hash % adjectives.length;
    const nounIndex = (hash * 7) % nouns.length;

    return `${adjectives[adjIndex]} ${nouns[nounIndex]}`;
  }

  // Vérifier si on a la clé d'un pair
  hasPeerKey(peerId: string): boolean {
    return this.peerPublicKeys.has(peerId);
  }

  // Nettoyer les clés d'un pair déconnecté
  removePeerKey(peerId: string): void {
    this.peerPublicKeys.delete(peerId);
  }
}

export const cryptoService = CryptoService.getInstance();
