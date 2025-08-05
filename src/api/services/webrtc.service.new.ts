import EventEmitter2 from 'eventemitter2';
import { Logger } from '@config/logger.config';
import { ConfigService } from '@config/env.config';
import { 
  WebRTCState, 
  CallEvent, 
  ICECandidateData, 
  CallOfferData, 
  CallAnswerData, 
  MediaConfiguration,
  CallStatistics,
  CallError,
  CallErrorType
} from '../../@types/call.types';

/**
 * WebRTC Service - Manages WebRTC call state and configuration
 * Note: Actual WebRTC peer connections run in the browser frontend
 * This service manages the server-side state and signaling coordination
 */
export class WebRTCService extends EventEmitter2 {
  private readonly logger = new Logger('WebRTCService');
  private activeCalls = new Map<string, WebRTCState>();
  private iceServers: RTCIceServer[];

  constructor(private configService: ConfigService) {
    super();
    this.setupICEServers();
    this.logger.info('WebRTCService initialized (state management only)');
  }

  private setupICEServers(): void {
    this.iceServers = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
    ];

    // Get TURN servers from environment (optional)
    try {
      const turnServer = process?.env?.WEBRTC_TURN_SERVERS;
      const turnUsername = process?.env?.WEBRTC_TURN_USERNAME;
      const turnPassword = process?.env?.WEBRTC_TURN_PASSWORD;

      if (turnServer && turnUsername && turnPassword) {
        this.iceServers.push({
          urls: turnServer,
          username: turnUsername,
          credential: turnPassword
        });
        this.logger.info('TURN server configured');
      }
    } catch (error) {
      this.logger.warn('Environment variables not available');
    }
  }

  /**
   * Create a new WebRTC call state
   * Note: Actual peer connection is created in the frontend
   */
  public createCall(callId: string, config: MediaConfiguration): WebRTCState {
    try {
      const callState: WebRTCState = {
        callId,
        status: 'initializing',
        iceServers: this.iceServers,
        mediaConfig: config,
        statistics: {
          packetsLost: 0,
          packetsReceived: 0,
          bytesSent: 0,
          bytesReceived: 0,
          audioLevel: 0,
          videoResolution: undefined,
          connectionTime: 0
        },
        createdAt: new Date(),
        lastActivity: new Date()
      };

      this.activeCalls.set(callId, callState);
      
      this.emit('call-created', {
        callId,
        iceServers: this.iceServers,
        mediaConfig: config
      });

      this.logger.info(`WebRTC call state created: ${callId}`);
      return callState;

    } catch (error) {
      this.logger.error(`Failed to create call: ${(error as Error).message}`);
      this.emit('call-error', {
        callId,
        error: {
          type: 'setup_failed' as CallErrorType,
          message: (error as Error).message,
          timestamp: new Date()
        }
      });
      throw error;
    }
  }

  /**
   * Update call status
   */
  public updateCallStatus(callId: string, status: string): void {
    const callState = this.activeCalls.get(callId);
    if (callState) {
      callState.status = status;
      callState.lastActivity = new Date();
      
      this.emit('call-status-update', {
        callId,
        status,
        timestamp: new Date()
      });

      this.logger.debug(`Call ${callId} status updated to: ${status}`);
    }
  }

  /**
   * Handle ICE candidate from frontend
   */
  public handleIceCandidate(callId: string, candidate: ICECandidateData): void {
    const callState = this.activeCalls.get(callId);
    if (callState) {
      callState.lastActivity = new Date();
      
      this.emit('ice-candidate-processed', {
        callId,
        candidate: candidate.candidate,
        timestamp: new Date()
      });

      this.logger.debug(`ICE candidate processed for call: ${callId}`);
    }
  }

  /**
   * Handle call offer from frontend
   */
  public handleOffer(callId: string, offer: CallOfferData): void {
    const callState = this.activeCalls.get(callId);
    if (callState) {
      callState.status = 'offer-created';
      callState.lastActivity = new Date();
      
      this.emit('offer-processed', {
        callId,
        offer: offer.offer,
        timestamp: new Date()
      });

      this.logger.info(`Call offer processed for: ${callId}`);
    }
  }

  /**
   * Handle call answer from frontend
   */
  public handleAnswer(callId: string, answer: CallAnswerData): void {
    const callState = this.activeCalls.get(callId);
    if (callState) {
      callState.status = 'answer-created';
      callState.lastActivity = new Date();
      
      this.emit('answer-processed', {
        callId,
        answer: answer.answer,
        timestamp: new Date()
      });

      this.logger.info(`Call answer processed for: ${callId}`);
    }
  }

  /**
   * End a call and cleanup
   */
  public endCall(callId: string, reason: string = 'ended'): void {
    const callState = this.activeCalls.get(callId);
    if (callState) {
      callState.status = 'ended';
      callState.endedAt = new Date();
      
      // Calculate call duration
      if (callState.createdAt) {
        const duration = callState.endedAt.getTime() - callState.createdAt.getTime();
        callState.statistics.connectionTime = Math.floor(duration / 1000);
      }

      this.emit('call-ended', {
        callId,
        reason,
        duration: callState.statistics.connectionTime,
        timestamp: new Date()
      });

      // Remove from active calls after a delay to allow cleanup
      setTimeout(() => {
        this.activeCalls.delete(callId);
      }, 5000);

      this.logger.info(`Call ended: ${callId}, reason: ${reason}`);
    }
  }

  /**
   * Get call state
   */
  public getCallState(callId: string): WebRTCState | undefined {
    return this.activeCalls.get(callId);
  }

  /**
   * Get all active calls
   */
  public getActiveCalls(): Map<string, WebRTCState> {
    return new Map(this.activeCalls);
  }

  /**
   * Get ICE servers configuration for frontend
   */
  public getICEServers(): RTCIceServer[] {
    return [...this.iceServers];
  }

  /**
   * Update call statistics
   */
  public updateStatistics(callId: string, stats: Partial<CallStatistics>): void {
    const callState = this.activeCalls.get(callId);
    if (callState && callState.statistics) {
      Object.assign(callState.statistics, stats);
      callState.lastActivity = new Date();
      
      this.emit('statistics-updated', {
        callId,
        statistics: callState.statistics,
        timestamp: new Date()
      });

      this.logger.debug(`Statistics updated for call: ${callId}`);
    }
  }

  /**
   * Cleanup inactive calls
   */
  public cleanupInactiveCalls(maxInactiveMinutes: number = 30): void {
    const now = new Date();
    const maxInactiveMs = maxInactiveMinutes * 60 * 1000;

    for (const [callId, callState] of this.activeCalls.entries()) {
      const inactiveTime = now.getTime() - callState.lastActivity.getTime();
      
      if (inactiveTime > maxInactiveMs) {
        this.logger.warn(`Cleaning up inactive call: ${callId}`);
        this.endCall(callId, 'inactive_timeout');
      }
    }
  }

  /**
   * Get service status
   */
  public getStatus(): any {
    return {
      activeCalls: this.activeCalls.size,
      iceServers: this.iceServers.length,
      uptime: process.uptime?.() || 0,
      calls: Array.from(this.activeCalls.entries()).map(([id, state]) => ({
        id,
        status: state.status,
        duration: state.statistics.connectionTime,
        lastActivity: state.lastActivity
      }))
    };
  }
}
