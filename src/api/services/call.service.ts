import EventEmitter2 from 'eventemitter2';
import { Logger } from '@config/logger.config';
import { ConfigService } from '@config/env.config';
import { PrismaRepository } from '@api/repository/repository.service';
import { WebRTCService } from './webrtc.service';
import { BadRequestException, NotFoundException, InternalServerErrorException } from '@exceptions/index';
import { 
  RealTimeCall, 
  CallEvent, 
  ICECandidateData, 
  CallOfferData, 
  CallAnswerData, 
  MediaConfiguration,
  CallStatistics,
  CallError,
  CallErrorType,
  CallStatusUpdate
} from '../../@types/call.types';
import { v4 as uuidv4 } from 'uuid';

export class CallService {
  private readonly logger = new Logger('CallService');
  private activeCalls = new Map<string, RealTimeCall>();
  private callTimeouts = new Map<string, NodeJS.Timeout>();

  constructor(
    private configService: ConfigService,
    private prismaRepository: PrismaRepository,
    private eventEmitter: EventEmitter2,
    private webrtcService: WebRTCService
  ) {
    this.setupWebRTCEventHandlers();
  }

  private setupWebRTCEventHandlers(): void {
    this.eventEmitter.on('ice-candidate', (data: ICECandidateData) => {
      this.handleIceCandidate(data);
    });

    this.eventEmitter.on('call-connected', (data: { callId: string }) => {
      this.updateCallStatus(data.callId, 'accepted');
    });

    this.eventEmitter.on('call-disconnected', (data: { callId: string; reason: string }) => {
      this.endCall(data.callId, data.reason);
    });

    this.eventEmitter.on('call-error', (error: CallError) => {
      this.handleCallError(error);
    });
  }

  async initiateCall(
    instanceId: string,
    fromJid: string,
    toJid: string,
    type: 'audio' | 'video',
    timeout: number = 30
  ): Promise<{ callId: string; offer: RTCSessionDescriptionInit | null }> {
    try {
      const callId = uuidv4();
      
      // Create call record
      const call: RealTimeCall = {
        id: callId,
        instanceId,
        fromJid,
        toJid,
        type,
        status: 'offer',
        createdAt: new Date(),
        updatedAt: new Date()
      };

      this.activeCalls.set(callId, call);

      // Save to database if enabled
      if (this.configService.get<any>('DATABASE')?.SAVE_DATA?.CALLS) {
        await this.prismaRepository.call?.create({
          data: {
            id: callId,
            instanceId,
            fromJid,
            toJid,
            type: type.toUpperCase(),
            status: 'OFFER'
          }
        }).catch(() => {
          // Ignore database errors for now
        });
      }

      // Create media configuration
      const mediaConfig: MediaConfiguration = {
        audio: true,
        video: type === 'video'
      };

      // Create WebRTC call state
      this.webrtcService.createCall(callId, mediaConfig);

      // Set timeout for call
      const timeoutId = setTimeout(() => {
        this.endCall(callId, 'timeout');
      }, timeout * 1000);

      this.callTimeouts.set(callId, timeoutId);

      // Emit call event for WebSocket broadcasting
      this.eventEmitter.emit('call.offer', {
        callId,
        fromJid,
        toJid,
        type,
        sdp: null // SDP will be created by frontend
      });

      this.logger.info(`Call initiated: ${callId} from ${fromJid} to ${toJid}`);

      return { callId, offer: null };
    } catch (error) {
      this.logger.error(`Failed to initiate call: ${(error as Error).message}`);
      throw new BadRequestException(`Failed to initiate call: ${(error as Error).message}`);
    }
  }

  async acceptCall(
    callId: string,
    fromJid: string,
    mediaConfig: MediaConfiguration
  ): Promise<{ answer: RTCSessionDescriptionInit }> {
    try {
      const call = this.activeCalls.get(callId);
      if (!call) {
        throw new NotFoundException(`Call ${callId} not found`);
      }

      if (call.status !== 'offer' && call.status !== 'ringing') {
        throw new BadRequestException(`Call ${callId} cannot be accepted in status: ${call.status}`);
      }

      // Clear timeout
      const timeoutId = this.callTimeouts.get(callId);
      if (timeoutId) {
        clearTimeout(timeoutId);
        this.callTimeouts.delete(callId);
      }

      // Update call status
      call.status = 'accepted';
      call.startTime = new Date();
      call.updatedAt = new Date();

      // Update WebRTC state
      this.webrtcService.updateCallStatus(callId, 'accepted');

      // Update database
      if (this.configService.get<any>('DATABASE')?.SAVE_DATA?.CALLS) {
        await this.prismaRepository.call?.update({
          where: { id: callId },
          data: {
            status: 'ACCEPTED',
            startTime: call.startTime
          }
        }).catch(() => {
          // Ignore database errors
        });
      }

      // Emit call accepted event
      this.eventEmitter.emit('call.answer', {
        callId,
        fromJid,
        toJid: call.fromJid,
        sdp: null // SDP will be created by frontend
      });

      this.logger.info(`Call accepted: ${callId}`);

      return { answer: null };
    } catch (error) {
      this.logger.error(`Failed to accept call ${callId}: ${(error as Error).message}`);
      throw new BadRequestException(`Failed to accept call: ${(error as Error).message}`);
    }
  }

  async declineCall(callId: string, reason: string = 'declined'): Promise<void> {
    try {
      const call = this.activeCalls.get(callId);
      if (!call) {
        throw new NotFoundException(`Call ${callId} not found`);
      }

      // Clear timeout
      const timeoutId = this.callTimeouts.get(callId);
      if (timeoutId) {
        clearTimeout(timeoutId);
        this.callTimeouts.delete(callId);
      }

      // Update call status
      call.status = 'declined';
      call.endTime = new Date();
      call.updatedAt = new Date();

      // Clean up WebRTC resources
      await this.webrtcService.endCall(callId);

      // Update database
      if (this.configService.get<any>('DATABASE')?.SAVE_DATA?.CALLS) {
        await this.prismaRepository.call?.update({
          where: { id: callId },
          data: {
            status: 'DECLINED',
            endTime: call.endTime
          }
        }).catch(() => {
          // Ignore database errors
        });
      }

      // Emit call declined event
      this.eventEmitter.emit('call.decline', {
        callId,
        reason
      });

      // Remove from active calls
      this.activeCalls.delete(callId);

      this.logger.info(`Call declined: ${callId} - reason: ${reason}`);
    } catch (error) {
      this.logger.error(`Failed to decline call ${callId}: ${error.message}`);
      throw new BadRequestException(`Failed to decline call: ${error.message}`);
    }
  }

  async endCall(callId: string, reason: string = 'user_ended'): Promise<void> {
    try {
      const call = this.activeCalls.get(callId);
      if (!call) {
        this.logger.warn(`Attempted to end non-existent call: ${callId}`);
        return;
      }

      // Clear timeout
      const timeoutId = this.callTimeouts.get(callId);
      if (timeoutId) {
        clearTimeout(timeoutId);
        this.callTimeouts.delete(callId);
      }

      // Calculate duration if call was active
      let duration = 0;
      if (call.startTime) {
        duration = Math.floor((new Date().getTime() - call.startTime.getTime()) / 1000);
      }

      // Update call status
      call.status = 'ended';
      call.endTime = new Date();
      call.duration = duration;
      call.updatedAt = new Date();

      // Clean up WebRTC resources
      await this.webrtcService.endCall(callId);

      // Update database
      if (this.configService.get<any>('DATABASE')?.SAVE_DATA?.CALLS) {
        await this.prismaRepository.call?.update({
          where: { id: callId },
          data: {
            status: 'ENDED',
            endTime: call.endTime,
            duration
          }
        }).catch(() => {
          // Ignore database errors
        });
      }

      // Emit call ended event
      this.eventEmitter.emit('call.end', {
        callId,
        reason,
        duration
      });

      // Remove from active calls
      this.activeCalls.delete(callId);

      this.logger.info(`Call ended: ${callId} - duration: ${duration}s - reason: ${reason}`);
    } catch (error) {
      this.logger.error(`Failed to end call ${callId}: ${error.message}`);
    }
  }

  async handleIceCandidate(data: ICECandidateData): Promise<void> {
    try {
      this.webrtcService.handleIceCandidate(data.callId, data);
      
      // Broadcast ICE candidate to other peer via WebSocket
      this.eventEmitter.emit('call.ice-candidate', data);
      
      this.logger.debug(`ICE candidate handled for call ${data.callId}`);
    } catch (error) {
      this.logger.error(`Failed to handle ICE candidate for call ${data.callId}: ${(error as Error).message}`);
    }
  }

  async getCallStatus(callId: string): Promise<RealTimeCall | null> {
    const call = this.activeCalls.get(callId);
    if (!call) {
      // Try to get from database
      if (this.configService.get<any>('DATABASE')?.SAVE_DATA?.CALLS) {
        try {
          const dbCall = await this.prismaRepository.call?.findUnique({
            where: { id: callId }
          });
          
          if (dbCall) {
            return {
              id: dbCall.id,
              instanceId: dbCall.instanceId,
              fromJid: dbCall.fromJid,
              toJid: dbCall.toJid,
              type: dbCall.type.toLowerCase() as 'audio' | 'video',
              status: dbCall.status.toLowerCase() as any,
              startTime: dbCall.startTime,
              endTime: dbCall.endTime,
              duration: dbCall.duration,
              localSdp: dbCall.localSdp,
              remoteSdp: dbCall.remoteSdp,
              createdAt: dbCall.createdAt,
              updatedAt: dbCall.updatedAt
            };
          }
        } catch (error) {
          this.logger.error(`Failed to get call from database: ${error.message}`);
        }
      }
      return null;
    }

    return { ...call };
  }

  async getCallStatistics(callId: string): Promise<CallStatistics | null> {
    const webrtcState = this.webrtcService.getCallState(callId);
    return webrtcState?.statistics || null;
  }

  async getAllActiveCalls(): Promise<RealTimeCall[]> {
    return Array.from(this.activeCalls.values());
  }

  private async updateCallStatus(callId: string, status: RealTimeCall['status']): Promise<void> {
    const call = this.activeCalls.get(callId);
    if (call) {
      call.status = status;
      call.updatedAt = new Date();

      // Update database
      if (this.configService.get<any>('DATABASE')?.SAVE_DATA?.CALLS) {
        await this.prismaRepository.call?.update({
          where: { id: callId },
          data: { status: status.toUpperCase() }
        }).catch(() => {
          // Ignore database errors
        });
      }

      // Emit status update
      this.eventEmitter.emit('call.status-update', {
        callId,
        status,
        timestamp: Date.now()
      });
    }
  }

  private async handleCallError(error: CallError): Promise<void> {
    this.logger.error(`Call error: ${error.type} - ${error.message}`);
    
    // Emit error event
    this.eventEmitter.emit('call.error', error);
  }

  // Clean up expired calls periodically
  async cleanupExpiredCalls(): Promise<void> {
    const now = new Date();
    const maxCallDuration = 3600000; // 1 hour in milliseconds

    for (const [callId, call] of this.activeCalls.entries()) {
      const age = now.getTime() - call.createdAt.getTime();
      
      if (age > maxCallDuration) {
        this.logger.warn(`Cleaning up expired call: ${callId}`);
        await this.endCall(callId, 'timeout');
      }
    }
  }
}
