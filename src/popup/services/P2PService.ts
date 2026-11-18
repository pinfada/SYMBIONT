// Service P2P décentralisé avec WebRTC pour connexion directe entre organismes
import { generateSecureUUID } from '@shared/utils/uuid';
import { logger } from '@shared/utils/secureLogger';
import { SecureRandom } from '@shared/utils/secureRandom';
import { P2P_CONFIG } from '@/config/p2p.config';
import { cryptoService } from './CryptoService';
import { organismStateManager, type OrganismState } from '@shared/services/OrganismStateManager';
import {
  parsePeerMessage,
  sanitizeAnnounceProfile,
  clampShareAmount,
  clampConsciousness,
  PeerRateLimiter,
} from './p2p/messageValidation';

export interface P2PPeer {
  id: string;
  organism: {
    id: string;
    name: string;
    generation: number;
    health: number;
    energy: number;
    consciousness: number;
    mutations: number;
    dna: string;
    createdAt: number;
    traits: Record<string, number>;
  };
  connection: RTCPeerConnection;
  dataChannel: RTCDataChannel | null;
  status: 'connecting' | 'connected' | 'disconnected';
  lastSeen: number;
  publicKey?: string; // Clé publique pour le chiffrement E2E
  displayName?: string; // Nom anonyme généré
  hasEncryption?: boolean; // Indique si le chiffrement est actif
}

export interface P2PMessage {
  type: 'organism_update' | 'energy_share' | 'consciousness_sync' | 'mutation_exchange' | 'chat' | 'discovery' | 'key_exchange';
  from: string;
  to?: string;
  data: any;
  timestamp: number;
  encrypted?: boolean; // Indique si le message est chiffré
}

// Configuration ICE depuis le fichier de config
const ICE_SERVERS = P2P_CONFIG.ICE_SERVERS;

// Configuration pour le signaling via BroadcastChannel (entre onglets) ou WebSocket
// const SIGNALING_METHODS = {
//   BROADCAST: 'broadcast',  // Entre onglets du même navigateur
//   WEBSOCKET: 'websocket',  // Via serveur de signaling
//   WEBTORRENT: 'webtorrent', // Via DHT WebTorrent (vraiment décentralisé)
//   LIBP2P: 'libp2p'        // Via libp2p (IPFS-like)
// };

class P2PService {
  private static instance: P2PService;
  private peers: Map<string, P2PPeer> = new Map();
  private myId: string;
  private myOrganism: any;
  private broadcastChannel: BroadcastChannel | null = null;
  private signalingSocket: WebSocket | null = null;
  private messageHandlers: Map<string, (msg: P2PMessage) => void> = new Map();
  private discoveryInterval?: ReturnType<typeof setInterval>;
  private signalingPingInterval: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectDelayMs = 5000;
  private connectingSignaling = false;
  private readonly rateLimiter = new PeerRateLimiter();
  /** Candidats ICE arrivés avant setRemoteDescription, par pair. */
  private pendingIceCandidates: Map<string, RTCIceCandidateInit[]> = new Map();

  private constructor() {
    this.myId = this.getMyPeerId();
    this.loadMyOrganism();
    this.bindCanonicalOrganismState();
    this.initializeSignaling();
    this.startDiscovery();
  }

  private bindCanonicalOrganismState(): void {
    const apply = (state: OrganismState) => {
      this.myOrganism = {
        ...this.myOrganism,
        id: this.myId,
        name: 'Moi',
        generation: state.evolutionStage,
        energy: state.energy / 100,
        consciousness: state.consciousness / 100,
      };
    };
    apply(organismStateManager.getState());
    organismStateManager.subscribe(apply);
  }

  static getInstance(): P2PService {
    if (!this.instance) {
      this.instance = new P2PService();
    }
    return this.instance;
  }

  private getMyPeerId(): string {
    let peerId = localStorage.getItem('symbiont_peer_id');
    if (!peerId) {
      peerId = generateSecureUUID();
      localStorage.setItem('symbiont_peer_id', peerId);
    }
    return peerId;
  }

  private loadMyOrganism(): void {
    const organismData = localStorage.getItem('symbiont_organism');
    if (organismData) {
      const organism = JSON.parse(organismData);
      this.myOrganism = {
        id: this.myId,
        name: 'Moi',
        generation: organism.generation || 1,
        health: organism.health || 1,
        energy: organism.energy || 0.8,
        consciousness: organism.consciousness || 0.5,
        mutations: organism.mutations?.length || 0,
        dna: organism.dna || this.generateDNA(),
        createdAt: organism.createdAt || Date.now(),
        traits: organism.traits || {}
      };
    } else {
      this.myOrganism = this.createDefaultOrganism();
    }
  }

  private createDefaultOrganism(): any {
    return {
      id: this.myId,
      name: 'Moi',
      generation: 1,
      health: 1,
      energy: 0.8,
      consciousness: 0.5,
      mutations: 0,
      dna: this.generateDNA(),
      createdAt: Date.now(),
      traits: {
        empathy: 0.5,
        creativity: 0.5,
        curiosity: 0.5,
        focus: 0.5,
        resilience: 0.5
      }
    };
  }

  private generateDNA(): string {
    const bases = ['A', 'T', 'G', 'C'];
    let dna = '';
    for (let i = 0; i < 64; i++) {
      dna += bases[Math.floor(SecureRandom.random() * 4)];
    }
    return dna;
  }

  private initializeSignaling(): void {
    // Méthode 1: BroadcastChannel pour découverte locale (même machine)
    try {
      this.broadcastChannel = new BroadcastChannel('symbiont_p2p_discovery');
      this.broadcastChannel.onmessage = (event) => {
        logger.info('P2P: Message BroadcastChannel reçu:', event.data);
        this.handleSignalingMessage(event.data);
      };
      logger.info('P2P: BroadcastChannel initialisé avec succès');
    } catch (e) {
      logger.warn('P2P: BroadcastChannel non disponible:', e);
    }

    // Méthode 2: WebSocket pour signaling global
    // Maintenant actif avec WSS sur Render !
    void this.connectToSignalingServer();
    logger.info('P2P: Tentative de connexion au serveur de signaling WSS...');

    // Méthode 3: DHT via WebTorrent (vraiment décentralisé)
    // this.initializeWebTorrent();
  }

  private async connectToSignalingServer(): Promise<void> {
    // Single-flight : une seule tentative de connexion à la fois, sinon
    // chaque déconnexion empilait des reconnexions (et leurs pings) en parallèle.
    if (this.connectingSignaling) return;
    this.connectingSignaling = true;
    try {
      for (const server of P2P_CONFIG.SIGNALING_SERVERS) {
        const socket = await this.trySignalingServer(server);
        if (socket) {
          this.attachSignalingSocket(socket, server);
          this.reconnectDelayMs = 5000; // succès : réarmer le backoff
          return;
        }
      }
      logger.warn('P2P: Aucun serveur de signaling disponible, mode local uniquement');
      this.scheduleReconnect();
    } finally {
      this.connectingSignaling = false;
    }
  }

  /** Ouvre un socket vers `server` ; null si échec/timeout (socket refermée). */
  private trySignalingServer(server: string): Promise<WebSocket | null> {
    return new Promise((resolve) => {
      logger.info(`P2P: Tentative de connexion à ${server}...`);
      let socket: WebSocket;
      try {
        socket = new WebSocket(server);
      } catch (e) {
        logger.warn(`P2P: Impossible de se connecter à ${server}:`, e);
        resolve(null);
        return;
      }
      const timeout = setTimeout(() => {
        socket.close();
        resolve(null);
      }, 5000);
      socket.onopen = () => {
        clearTimeout(timeout);
        resolve(socket);
      };
      socket.onerror = () => {
        clearTimeout(timeout);
        logger.warn(`P2P: Erreur serveur ${server}`);
        socket.close();
        resolve(null);
      };
    });
  }

  /** Installe les handlers sur un socket fraîchement ouvert et s'annonce. */
  private attachSignalingSocket(socket: WebSocket, server: string): void {
    // Fermer proprement l'éventuel socket précédent et son ping.
    this.clearSignalingPing();
    if (this.signalingSocket && this.signalingSocket !== socket) {
      this.signalingSocket.onclose = null;
      this.signalingSocket.close();
    }
    this.signalingSocket = socket;
    logger.info(`P2P: ✅ Connecté au serveur de signaling ${server}`);

    this.announceToSignaling();

    // Un seul ping périodique, mémorisé pour être nettoyé à la déconnexion.
    this.signalingPingInterval = setInterval(() => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'ping', peerId: this.myId }));
      }
    }, P2P_CONFIG.TIMEOUTS.HEARTBEAT_INTERVAL);

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        switch (data.type) {
          case 'peers_list':
            logger.info(`P2P: Reçu liste de ${data.peers?.length || 0} pairs`);
            data.peers?.forEach((peer: any) => {
              if (typeof peer?.peerId === 'string' && !this.peers.has(peer.peerId)) {
                this.connectToPeer(peer.peerId, peer.organism);
              }
            });
            break;

          case 'peer_left': {
            logger.info(`P2P: Pair déconnecté: ${data.peerId}`);
            const peer = this.peers.get(data.peerId);
            if (peer) {
              peer.connection.close();
              this.peers.delete(data.peerId);
              cryptoService.removePeerKey(data.peerId);
              this.rateLimiter.forget(data.peerId);
            }
            break;
          }

          case 'pong':
          case 'server_stats':
          case 'peer_not_found':
            break;

          case 'server_shutdown':
            logger.warn('P2P: Le serveur de signaling annonce son arrêt.');
            break;

          case 'error':
            logger.error('P2P: Erreur serveur:', data.message);
            break;

          default:
            this.handleSignalingMessage(data);
        }
      } catch (error) {
        logger.error('P2P: Erreur parsing message:', error);
      }
    };

    socket.onclose = () => {
      logger.warn(`P2P: Déconnecté du serveur ${server}`);
      this.clearSignalingPing();
      if (this.signalingSocket === socket) this.signalingSocket = null;
      this.scheduleReconnect();
    };
  }

  /** S'annonce au serveur avec le profil public minimal (jamais ADN/traits). */
  private announceToSignaling(): void {
    if (this.signalingSocket?.readyState !== WebSocket.OPEN) return;
    this.signalingSocket.send(JSON.stringify({
      type: 'announce',
      peerId: this.myId,
      organism: sanitizeAnnounceProfile(this.myOrganism),
      timestamp: Date.now(),
    }));
  }

  private clearSignalingPing(): void {
    if (this.signalingPingInterval) {
      clearInterval(this.signalingPingInterval);
      this.signalingPingInterval = null;
    }
  }

  /** Reconnexion avec backoff exponentiel borné (5 s → 60 s) + jitter. */
  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    const jitter = SecureRandom.random() * 1000;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connectToSignalingServer();
    }, this.reconnectDelayMs + jitter);
    this.reconnectDelayMs = Math.min(60000, this.reconnectDelayMs * 2);
  }

  /*
  private _initializeWebTorrent(): void {
    // WebTorrent permet un vrai P2P via DHT (Distributed Hash Table)
    // Cela fonctionne sans serveur central
    try {
      const infoHash = 'symbiont-network-2024'; // Hash partagé par tous les organismes

      // Créer un "torrent" virtuel pour la découverte
      const discoveryData = {
        peerId: this.myId,
        organism: this.myOrganism,
        timestamp: Date.now()
      };

      // Utiliser le hash comme canal de découverte
      this.broadcastDiscovery(infoHash, discoveryData);
    } catch (e) {
      logger.warn('P2P: WebTorrent non disponible');
    }
  }
  */

  private startDiscovery(): void {
    // Annoncer notre présence régulièrement (cadence depuis la config, pas
    // de valeur magique) et nettoyer les pairs muets.
    this.discoveryInterval = setInterval(() => {
      this.announcePresence();
      this.cleanupDisconnectedPeers();
    }, P2P_CONFIG.TIMEOUTS.DISCOVERY_INTERVAL);

    // Annonce initiale immédiate
    this.announcePresence();
  }

  private announcePresence(): void {
    // Profil public minimal : l'ADN et les traits ne quittent le poste que
    // par le canal pair-à-pair chiffré, jamais via le serveur de signaling.
    const announcement = {
      type: 'announce',
      peerId: this.myId,
      organism: sanitizeAnnounceProfile(this.myOrganism),
      timestamp: Date.now()
    };

    logger.info('P2P: Announcing presence with ID:', this.myId);

    // Un envoi par canal, sans doublon.
    this.broadcastChannel?.postMessage(announcement);
    if (this.signalingSocket?.readyState === WebSocket.OPEN) {
      this.signalingSocket.send(JSON.stringify(announcement));
    }
  }

  private handleSignalingMessage(message: any): void {
    if (!message || typeof message.peerId !== 'string' || message.peerId.length === 0) return;
    if (message.peerId === this.myId) return; // Ignorer nos propres messages

    // Contrôle d'adressage : le BroadcastChannel diffuse à TOUS les contextes
    // locaux — sans ce filtre, chaque popup consommait les offres/réponses/ICE
    // destinées aux autres et détruisait leurs connexions en cours.
    if (typeof message.targetPeerId === 'string' && message.targetPeerId !== this.myId) return;

    switch (message.type) {
      case 'announce':
      case 'discovery':
        if (!this.peers.has(message.peerId)) {
          this.connectToPeer(message.peerId, message.organism || message.data?.organism);
        }
        break;

      case 'offer':
        this.handleOffer(message.peerId, message.offer);
        break;

      case 'answer':
        this.handleAnswer(message.peerId, message.answer);
        break;

      case 'ice-candidate':
        this.handleIceCandidate(message.peerId, message.candidate);
        break;
    }
  }

  private async connectToPeer(peerId: string, organismData: any): Promise<void> {
    if (typeof peerId !== 'string' || peerId.length === 0 || peerId.length > 64) return;

    // Borne dure sur le nombre de pairs (config, jamais appliquée avant).
    if (this.peers.size >= P2P_CONFIG.LIMITS.MAX_PEERS) {
      logger.warn(`P2P: MAX_PEERS atteint (${P2P_CONFIG.LIMITS.MAX_PEERS}), connexion refusée à ${peerId}`);
      return;
    }

    // Vérifier si une connexion existe déjà ou est en cours
    const existingPeer = this.peers.get(peerId);
    if (existingPeer) {
      // Si déjà connecté ou en cours de connexion, ne pas reconnecter
      if (existingPeer.status === 'connected' || existingPeer.status === 'connecting') {
        logger.info(`P2P: Déjà connecté ou en cours avec ${peerId}`);
        return;
      }
      // Si déconnecté, nettoyer avant de reconnecter
      existingPeer.connection.close();
      this.peers.delete(peerId);
    }

    // Pour éviter les connexions simultanées, on décide qui initie selon l'ID
    // Le pair avec l'ID le plus petit initie la connexion
    if (peerId < this.myId) {
      logger.info(`P2P: En attente de connexion de ${peerId} (son ID est plus petit)`);
      return;
    }

    logger.info(`P2P: Initiation de connexion au pair ${peerId}`);

    const connection = new RTCPeerConnection({
      iceServers: ICE_SERVERS
    });

    const peer: P2PPeer = {
      id: peerId,
      organism: organismData,
      connection,
      dataChannel: null,
      status: 'connecting',
      lastSeen: Date.now()
    };

    this.peers.set(peerId, peer);

    // Gérer les candidats ICE
    connection.onicecandidate = (event) => {
      if (event.candidate) {
        // Convertir RTCIceCandidate en objet simple pour éviter l'erreur de clonage
        const candidateInit = {
          candidate: event.candidate.candidate,
          sdpMid: event.candidate.sdpMid,
          sdpMLineIndex: event.candidate.sdpMLineIndex,
          usernameFragment: event.candidate.usernameFragment
        };

        this.sendSignalingMessage({
          type: 'ice-candidate',
          peerId: this.myId,
          targetPeerId: peerId,
          candidate: candidateInit
        });
      }
    };

    // Créer un canal de données
    const dataChannel = connection.createDataChannel('symbiont-data', {
      ordered: true,
      maxPacketLifeTime: 3000
    });

    dataChannel.onopen = async () => {
      logger.info(`P2P: Canal ouvert avec ${peerId}`);
      peer.dataChannel = dataChannel;
      peer.status = 'connected';
      peer.lastSeen = Date.now();

      // Générer un nom anonyme pour ce pair
      peer.displayName = cryptoService.generateAnonymousName(peerId);

      // Échanger les clés publiques pour le chiffrement E2E
      try {
        const myPublicKey = await cryptoService.getPublicKeyString();
        await this.sendToPeer(peerId, {
          type: 'key_exchange',
          from: this.myId,
          data: { publicKey: myPublicKey },
          timestamp: Date.now()
        });
        logger.info(`P2P: Clé publique envoyée à ${peerId}`);
      } catch (error) {
        logger.error('P2P: Erreur envoi clé publique:', error);
      }

      // Envoyer notre organisme
      await this.sendToPeer(peerId, {
        type: 'organism_update',
        from: this.myId,
        data: this.myOrganism,
        timestamp: Date.now()
      });
    };

    dataChannel.onmessage = async (event) => {
      await this.handlePeerMessage(peerId, event.data);
    };

    dataChannel.onclose = () => {
      logger.info(`P2P: Canal fermé avec ${peerId}`);
      peer.status = 'disconnected';
    };

    // Créer et envoyer une offre
    const offer = await connection.createOffer();
    await connection.setLocalDescription(offer);

    this.sendSignalingMessage({
      type: 'offer',
      peerId: this.myId,
      targetPeerId: peerId,
      offer: offer
    });
  }

  private async handleOffer(peerId: string, offer: RTCSessionDescriptionInit): Promise<void> {
    logger.info(`P2P: Offre reçue de ${peerId}`);

    // Vérifier si on a déjà une connexion avec ce pair
    const existingPeer = this.peers.get(peerId);
    if (existingPeer && (existingPeer.status === 'connected' || existingPeer.status === 'connecting')) {
      logger.info(`P2P: Ignoré offre de ${peerId}, déjà connecté ou en cours`);
      return;
    }

    // Nettoyer toute connexion existante
    if (existingPeer) {
      existingPeer.connection.close();
      this.peers.delete(peerId);
    }

    const connection = new RTCPeerConnection({
      iceServers: ICE_SERVERS
    });

    const peer: P2PPeer = {
      id: peerId,
      organism: null as any, // Sera mis à jour
      connection,
      dataChannel: null,
      status: 'connecting',
      lastSeen: Date.now()
    };

    this.peers.set(peerId, peer);

    connection.onicecandidate = (event) => {
      if (event.candidate) {
        // Convertir RTCIceCandidate en objet simple pour éviter l'erreur de clonage
        const candidateInit = {
          candidate: event.candidate.candidate,
          sdpMid: event.candidate.sdpMid,
          sdpMLineIndex: event.candidate.sdpMLineIndex,
          usernameFragment: event.candidate.usernameFragment
        };

        this.sendSignalingMessage({
          type: 'ice-candidate',
          peerId: this.myId,
          targetPeerId: peerId,
          candidate: candidateInit
        });
      }
    };

    connection.ondatachannel = (event) => {
      const dataChannel = event.channel;
      peer.dataChannel = dataChannel;

      dataChannel.onopen = async () => {
        logger.info(`P2P: Canal accepté de ${peerId}`);
        peer.status = 'connected';
        peer.lastSeen = Date.now();

        // Générer un nom anonyme pour ce pair
        peer.displayName = cryptoService.generateAnonymousName(peerId);

        // Échanger les clés publiques pour le chiffrement E2E
        try {
          const myPublicKey = await cryptoService.getPublicKeyString();
          await this.sendToPeer(peerId, {
            type: 'key_exchange',
            from: this.myId,
            data: { publicKey: myPublicKey },
            timestamp: Date.now()
          });
          logger.info(`P2P: Clé publique envoyée à ${peerId}`);
        } catch (error) {
          logger.error('P2P: Erreur envoi clé publique:', error);
        }

        // Envoyer notre organisme
        await this.sendToPeer(peerId, {
          type: 'organism_update',
          from: this.myId,
          data: this.myOrganism,
          timestamp: Date.now()
        });
      };

      dataChannel.onmessage = async (event) => {
        await this.handlePeerMessage(peerId, event.data);
      };
    };

    await connection.setRemoteDescription(offer);
    await this.flushPendingIceCandidates(peerId, connection);
    const answer = await connection.createAnswer();
    await connection.setLocalDescription(answer);

    this.sendSignalingMessage({
      type: 'answer',
      peerId: this.myId,
      targetPeerId: peerId,
      answer: answer
    });
  }

  private async handleAnswer(peerId: string, answer: RTCSessionDescriptionInit): Promise<void> {
    const peer = this.peers.get(peerId);
    if (!peer) {
      logger.warn(`P2P: Réponse ignorée de ${peerId}, pair inconnu`);
      return;
    }

    // Vérifier l'état de signaling de la connexion
    const signalingState = peer.connection.signalingState;
    if (signalingState !== 'have-local-offer') {
      logger.warn(`P2P: Réponse ignorée de ${peerId}, état incorrect: ${signalingState}`);
      return;
    }

    try {
      await peer.connection.setRemoteDescription(answer);
      await this.flushPendingIceCandidates(peerId, peer.connection);
      logger.info(`P2P: Réponse traitée de ${peerId}`);
    } catch (error) {
      logger.error(`P2P: Erreur lors du traitement de la réponse de ${peerId}:`, error);
      // Nettoyer la connexion en cas d'erreur
      peer.connection.close();
      this.peers.delete(peerId);
    }
  }

  private async handleIceCandidate(peerId: string, candidate: RTCIceCandidateInit): Promise<void> {
    const peer = this.peers.get(peerId);
    if (!peer) return;

    // Un candidat qui arrive avant setRemoteDescription faisait rejeter
    // addIceCandidate (unhandled rejection) : on le met en attente.
    if (!peer.connection.remoteDescription) {
      const pending = this.pendingIceCandidates.get(peerId) ?? [];
      pending.push(candidate);
      this.pendingIceCandidates.set(peerId, pending.slice(-30));
      return;
    }

    try {
      await peer.connection.addIceCandidate(candidate);
    } catch (error) {
      logger.warn(`P2P: Candidat ICE rejeté pour ${peerId}:`, error);
    }
  }

  /** Rejoue les candidats ICE arrivés avant la description distante. */
  private async flushPendingIceCandidates(peerId: string, connection: RTCPeerConnection): Promise<void> {
    const pending = this.pendingIceCandidates.get(peerId);
    if (!pending?.length) return;
    this.pendingIceCandidates.delete(peerId);
    for (const candidate of pending) {
      try {
        await connection.addIceCandidate(candidate);
      } catch (error) {
        logger.warn(`P2P: Candidat ICE différé rejeté pour ${peerId}:`, error);
      }
    }
  }

  /**
   * Point d'entrée de TOUT ce qui arrive d'un pair par le canal de données.
   * `raw` est la trame brute (chaîne) : validation stricte, déchiffrement
   * fail-closed, puis rate limiting AVANT de toucher l'état de l'organisme.
   */
  private async handlePeerMessage(peerId: string, raw: unknown): Promise<void> {
    const peer = this.peers.get(peerId);
    if (!peer) return;

    let message = parsePeerMessage(typeof raw === 'string' ? raw : '');
    if (!message) {
      logger.warn(`P2P: Message invalide ignoré de ${peerId}`);
      return;
    }
    peer.lastSeen = Date.now();

    // Déchiffrement fail-closed : un message chiffré illisible est JETÉ
    // (l'ancien code renvoyait le texte brut, masquant toute corruption).
    if (message.encrypted && typeof message.data === 'string') {
      let decrypted: string;
      try {
        decrypted = await cryptoService.decryptMessage(message.data);
      } catch (error) {
        logger.error('P2P: Erreur déchiffrement message:', error);
        return;
      }
      let decryptedData: unknown;
      try {
        decryptedData = JSON.parse(decrypted);
      } catch {
        logger.warn(`P2P: Contenu déchiffré illisible de ${peerId}`);
        return;
      }
      // Re-valider le message reconstruit : les bornes par type (taille du
      // chat, etc.) s'appliquent au contenu en clair.
      const revalidated = parsePeerMessage(
        JSON.stringify({ ...message, data: decryptedData, encrypted: false }),
      );
      if (!revalidated) {
        logger.warn(`P2P: Message déchiffré invalide de ${peerId}`);
        return;
      }
      message = revalidated;
    }

    // L'expéditeur revendiqué doit être le pair du canal — pas d'usurpation.
    if (message.from !== peerId) {
      logger.warn(`P2P: from=${message.from} ≠ canal ${peerId}, message ignoré`);
      return;
    }

    // Rate limiting par pair et par type : sans lui, un pair pouvait farmer
    // notre XP (energy_share) ou pousser tous nos traits à 1 (mutation_exchange).
    if (!this.rateLimiter.allow(peerId, message.type)) {
      logger.warn(`P2P: Rate limit dépassé par ${peerId} pour ${message.type}`);
      return;
    }

    switch (message.type) {
      case 'key_exchange': {
        const publicKey = (message.data as { publicKey?: unknown } | undefined)?.publicKey;
        if (typeof publicKey === 'string' && publicKey.length > 0 && publicKey.length < 4096) {
          try {
            await cryptoService.importPeerPublicKey(peerId, publicKey);
            peer.publicKey = publicKey;
            peer.hasEncryption = true;
            logger.info(`P2P: Clé publique reçue de ${peerId}, chiffrement E2E activé 🔐`);
          } catch {
            logger.warn(`P2P: Clé publique invalide de ${peerId}, chiffrement non activé`);
          }
        }
        break;
      }

      case 'organism_update':
        if (typeof message.data === 'object' && message.data !== null) {
          peer.organism = message.data as P2PPeer['organism'];
        }
        break;

      case 'energy_share':
        await this.handleEnergyShare(peerId, message.data);
        break;

      case 'consciousness_sync':
        await this.handleConsciousnessSync(peerId);
        break;

      case 'mutation_exchange':
        this.handleMutationExchange(peerId);
        break;

      case 'chat':
        this.handleChatMessage(peerId, message.data as { text: string });
        break;
    }

    // Notifier les handlers enregistrés
    this.messageHandlers.forEach(handler => handler(message as P2PMessage));
  }

  private async handleEnergyShare(peerId: string, data: unknown): Promise<void> {
    // Montant borné [0, 0.5] : la valeur vient d'un pair distant non fiable.
    const amount = clampShareAmount((data as { amount?: unknown } | undefined)?.amount);
    const state = organismStateManager.getState();
    await organismStateManager.updateState({
      energy: Math.min(100, state.energy + amount * 100),
      experience: state.experience + 10,
      socialInteractions: state.socialInteractions + 1,
      lastFeedTime: Date.now(),
      mood: 'happy',
    });
    logger.info(`P2P: Énergie reçue de ${peerId}: +${amount}`);
  }

  private async handleConsciousnessSync(peerId: string): Promise<void> {
    const peer = this.peers.get(peerId);
    if (peer && peer.organism) {
      // Valeur distante bornée [0,1] : un pair envoyant 1e9 maximisait notre conscience.
      const remote = clampConsciousness(peer.organism.consciousness);
      const avg = (clampConsciousness(this.myOrganism.consciousness) + remote) / 2;
      const state = organismStateManager.getState();
      await organismStateManager.updateState({
        consciousness: Math.max(0, Math.min(100, avg * 100)),
        experience: state.experience + 5,
        socialInteractions: state.socialInteractions + 1,
      });
      logger.info(`P2P: Conscience synchronisée avec ${peerId}: ${avg}`);
    }
  }

  private handleMutationExchange(peerId: string): void {
    this.myOrganism.mutations++;
    // Mutation d'un trait aléatoire
    const traits = Object.keys(this.myOrganism.traits);
    const trait = traits[Math.floor(SecureRandom.random() * traits.length)];
    this.myOrganism.traits[trait] = Math.min(1, this.myOrganism.traits[trait] + 0.1);
    this.saveOrganism();
    logger.info(`P2P: Mutation reçue de ${peerId}`);
  }

  private handleChatMessage(peerId: string, data: any): void {
    logger.info(`P2P: Message de ${peerId}: ${data.text}`);
    this.storeChatMessage(peerId, data.text);
  }

  private storeChatMessage(from: string, text: string, to?: string): void {
    const messages = JSON.parse(localStorage.getItem('symbiont_p2p_messages') || '[]');
    messages.push({
      from,
      ...(to ? { to } : {}),
      text,
      timestamp: Date.now()
    });
    localStorage.setItem('symbiont_p2p_messages', JSON.stringify(messages.slice(-100)));
  }

  private sendSignalingMessage(message: any): void {
    // Envoyer via les canaux disponibles. (Le fallback localStorage a été
    // retiré : écrit par tous, lu par personne.)

    // WebSocket prioritaire pour signaling WebRTC
    if (this.signalingSocket?.readyState === WebSocket.OPEN) {
      this.signalingSocket.send(JSON.stringify(message));
      logger.info(`P2P: Message envoyé via WSS: ${message.type}`);
    }

    // BroadcastChannel pour découverte locale
    if (this.broadcastChannel) {
      this.broadcastChannel.postMessage(message);
    }
  }

  private async sendToPeer(peerId: string, message: P2PMessage): Promise<void> {
    const peer = this.peers.get(peerId);
    if (!peer || !peer.dataChannel || peer.dataChannel.readyState !== 'open') return;

    let frame: string;
    if (peer.hasEncryption && message.type !== 'key_exchange' && cryptoService.hasPeerKey(peerId)) {
      // Fail-closed : si le chiffrement échoue, on N'ENVOIE PAS. L'ancien
      // repli « en clair si erreur » transformait chaque incident crypto en
      // fuite de données (et RSA seul échouait dès 190 octets).
      try {
        const encryptedData = await cryptoService.encryptForPeer(peerId, JSON.stringify(message.data));
        frame = JSON.stringify({ ...message, data: encryptedData, encrypted: true });
        logger.info(`P2P: Message chiffré envoyé à ${peerId} 🔐`);
      } catch (error) {
        logger.error(`P2P: Chiffrement échoué pour ${peerId}, message NON envoyé:`, error);
        return;
      }
    } else {
      frame = JSON.stringify(message);
    }

    if (frame.length > P2P_CONFIG.LIMITS.MAX_MESSAGE_SIZE) {
      logger.warn(`P2P: Message trop volumineux pour ${peerId} (${frame.length} o), non envoyé`);
      return;
    }
    peer.dataChannel.send(frame);
  }

  private saveOrganism(): void {
    localStorage.setItem('symbiont_organism', JSON.stringify(this.myOrganism));
  }

  private cleanupDisconnectedPeers(): void {
    const now = Date.now();
    const timeout = P2P_CONFIG.TIMEOUTS.PEER_TIMEOUT;

    this.peers.forEach((peer, peerId) => {
      // Un canal DTLS ouvert prouve que le pair est là même s'il est
      // silencieux : sans ce rafraîchissement, tout pair calme était tué
      // toutes les 30 s puis reconnecté (churn permanent).
      if (peer.dataChannel?.readyState === 'open') {
        peer.lastSeen = now;
        return;
      }
      if (now - peer.lastSeen > timeout) {
        logger.info(`P2P: Déconnexion du pair inactif ${peerId}`);

        // Nettoyer la clé de chiffrement et l'état associé
        cryptoService.removePeerKey(peerId);
        this.rateLimiter.forget(peerId);
        this.pendingIceCandidates.delete(peerId);

        peer.connection.close();
        if (peer.dataChannel) {
          peer.dataChannel.close();
        }
        this.peers.delete(peerId);
      }
    });
  }

  // === API PUBLIQUE ===

  getPeers(): P2PPeer[] {
    return Array.from(this.peers.values()).filter(p => p.status === 'connected');
  }

  getConnectedCount(): number {
    return this.getPeers().length;
  }

  async sendMessage(peerId: string, type: P2PMessage['type'], data: any): Promise<void> {
    await this.sendToPeer(peerId, {
      type,
      from: this.myId,
      to: peerId,
      data,
      timestamp: Date.now()
    });
  }

  async broadcast(type: P2PMessage['type'], data: any): Promise<void> {
    const message: P2PMessage = {
      type,
      from: this.myId,
      data,
      timestamp: Date.now()
    };

    const promises: Promise<void>[] = [];
    this.peers.forEach((peer, peerId) => {
      if (peer.status === 'connected') {
        promises.push(this.sendToPeer(peerId, message));
      }
    });

    await Promise.all(promises);
  }

  /**
   * Abonne un handler aux messages P2P. Retourne la fonction de
   * désinscription — les composants React DOIVENT l'appeler au démontage,
   * sinon les handlers s'accumulent pour toute la vie du popup.
   */
  onMessage(handler: (msg: P2PMessage) => void): () => void {
    const id = generateSecureUUID();
    this.messageHandlers.set(id, handler);
    return () => {
      this.messageHandlers.delete(id);
    };
  }

  async shareEnergy(peerId: string, amount: number = 0.1): Promise<void> {
    const peer = this.peers.get(peerId);
    if (!peer?.dataChannel || peer.status !== 'connected') return;
    await this.sendMessage(peerId, 'energy_share', { amount });
    const state = organismStateManager.getState();
    await organismStateManager.updateState({
      energy: Math.max(0, state.energy - amount * 100),
      experience: state.experience + 5,
      socialInteractions: state.socialInteractions + 1,
    });
  }

  async syncConsciousness(peerId: string): Promise<void> {
    await this.sendMessage(peerId, 'consciousness_sync', {
      consciousness: this.myOrganism.consciousness
    });
  }

  async exchangeMutation(peerId: string): Promise<void> {
    await this.sendMessage(peerId, 'mutation_exchange', {
      mutation: {
        type: 'trait_boost',
        trait: Object.keys(this.myOrganism.traits)[0]
      }
    });
  }

  async sendChat(text: string, peerId?: string): Promise<void> {
    if (peerId) {
      const peer = this.peers.get(peerId);
      if (!peer?.dataChannel || peer.status !== 'connected') return;
      await this.sendMessage(peerId, 'chat', { text });
      this.storeChatMessage(this.myId, text, peerId);
    } else {
      if (this.getConnectedCount() === 0) return;
      await this.broadcast('chat', { text });
      this.storeChatMessage(this.myId, text);
    }
  }

  getMyOrganism(): any {
    return this.myOrganism;
  }

  // Obtenir les informations détaillées d'un pair
  getPeerInfo(peerId: string): P2PPeer | undefined {
    return this.peers.get(peerId);
  }

  // Vérifier si les messages avec un pair sont chiffrés
  isPeerEncrypted(peerId: string): boolean {
    const peer = this.peers.get(peerId);
    return peer?.hasEncryption === true && cryptoService.hasPeerKey(peerId);
  }

  cleanup(): void {
    if (this.discoveryInterval) {
      clearInterval(this.discoveryInterval);
    }
    this.clearSignalingPing();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.pendingIceCandidates.clear();
    this.messageHandlers.clear();

    this.peers.forEach((peer, peerId) => {
      // Nettoyer les clés de chiffrement
      cryptoService.removePeerKey(peerId);

      peer.connection.close();
      if (peer.dataChannel) {
        peer.dataChannel.close();
      }
    });

    this.peers.clear();

    if (this.broadcastChannel) {
      this.broadcastChannel.close();
    }

    if (this.signalingSocket) {
      this.signalingSocket.close();
    }
  }
}

export const p2pService = P2PService.getInstance();
